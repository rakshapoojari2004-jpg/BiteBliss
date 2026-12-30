// Supabase Edge Function: razorpay-webhook
// Verifies raw request body HMAC-SHA256 signature with RAZORPAY_WEBHOOK_SECRET,
// deduplicates events via payment_webhook_events, and processes idempotently.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { buildCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import {
  resolveRazorpayWebhookSecrets,
  sendTransactionalOrderEmail,
  verifyWebhookSignature,
} from '../_shared/razorpay.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const webhookSecrets = resolveRazorpayWebhookSecrets();

    if (!supabaseUrl || !serviceRoleKey || webhookSecrets.length === 0) {
      return jsonResponse({ error: 'Webhook secrets are not configured' }, 500, req);
    }

    // Exact raw body required for Razorpay webhook signature verification
    const rawBody = await req.text();
    const signature = req.headers.get('x-razorpay-signature') || '';
    const headerEventId = req.headers.get('x-razorpay-event-id') || '';

    let sigValid = false;
    for (const secret of webhookSecrets) {
      if (await verifyWebhookSignature({ rawBody, signature, webhookSecret: secret })) {
        sigValid = true;
        break;
      }
    }

    let payload: Record<string, any> = {};
    try {
      payload = JSON.parse(rawBody || '{}');
    } catch {
      payload = {};
    }
    const eventType = String(payload.event || 'unknown');
    const paymentEntity = payload?.payload?.payment?.entity || null;
    const orderEntity = payload?.payload?.order?.entity || null;
    const refundEntity = payload?.payload?.refund?.entity || null;

    const rzpOrderId = paymentEntity?.order_id || orderEntity?.id || null;
    const rzpPaymentId = paymentEntity?.id || refundEntity?.payment_id || null;
    const eventId = headerEventId || `${eventType}:${rzpPaymentId || rzpOrderId || payload.created_at || Date.now()}`;

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    if (!sigValid) {
      await adminClient.from('payment_webhook_events').upsert(
        {
          event_id: `invalid-${Date.now()}-${eventId}`,
          event_type: eventType,
          razorpay_order_id: rzpOrderId,
          razorpay_payment_id: rzpPaymentId,
          signature_verified: false,
          processing_status: 'failed',
          error_message: 'Invalid webhook signature',
          payload,
        },
        { onConflict: 'event_id' }
      );
      return jsonResponse({ error: 'Invalid webhook signature' }, 401, req);
    }

    if (!payload || !payload.event) {
      return jsonResponse({ error: 'Malformed webhook payload' }, 400, req);
    }

    // Idempotency check
    const { data: existingEvent } = await adminClient
      .from('payment_webhook_events')
      .select('id, processing_status')
      .eq('event_id', eventId)
      .maybeSingle();

    if (existingEvent?.processing_status === 'processed') {
      return jsonResponse({ ok: true, deduplicated: true, event_id: eventId }, 200, req);
    }

    await adminClient.from('payment_webhook_events').upsert(
      {
        event_id: eventId,
        event_type: eventType,
        razorpay_order_id: rzpOrderId,
        razorpay_payment_id: rzpPaymentId,
        signature_verified: true,
        processing_status: 'received',
        payload,
      },
      { onConflict: 'event_id' }
    );

    try {
      if ((eventType === 'payment.captured' || eventType === 'order.paid') && paymentEntity?.order_id && paymentEntity?.id) {
        if (paymentEntity.status === 'captured') {
          const { data: confirmed, error: confErr } = await adminClient.rpc('confirm_verified_razorpay_payment', {
            p_razorpay_order_id: String(paymentEntity.order_id),
            p_razorpay_payment_id: String(paymentEntity.id),
            p_amount_paise: Number(paymentEntity.amount),
            p_currency: String(paymentEntity.currency || 'INR').toUpperCase(),
            p_method: String(paymentEntity.method || 'razorpay'),
            p_source: `webhook:${eventType}`,
            p_actor_user_id: null,
            p_raw_meta: { webhook_event_id: eventId },
          });
          if (confErr) throw confErr;

          if (confirmed?.customer_email && confirmed?.order_id) {
            const { data: claimedEmail } = await adminClient.rpc('claim_order_confirmation_email', {
              p_order_id: confirmed.order_id,
            });
            if (claimedEmail) {
              const appUrl = (Deno.env.get('APP_URL') || Deno.env.get('VITE_APP_URL') || 'https://bitebliss-tawny.vercel.app').replace(/\/+$/, '');
              await sendTransactionalOrderEmail({
                adminClient,
                toEmail: confirmed.customer_email,
                subject: `Order Confirmed — ${confirmed.order_number} | Bite & Bliss`,
                html: `<p>Dear ${confirmed.customer_name || 'Guest'},</p><p>Your payment for order <strong>${confirmed.order_number}</strong> (₹${Number(confirmed.total_amount || 0).toFixed(2)}) is confirmed.</p><p><a href="${appUrl}/account/orders/${confirmed.order_id}">View your order</a></p>`,
              });
            }
          }
        }
      } else if (eventType === 'payment.authorized' && paymentEntity?.order_id && paymentEntity?.id) {
        await adminClient
          .from('payments')
          .update({
            razorpay_payment_id: String(paymentEntity.id),
            method: String(paymentEntity.method || 'razorpay'),
            status: 'authorized',
          })
          .eq('razorpay_order_id', String(paymentEntity.order_id))
          .neq('status', 'paid');
        await adminClient
          .from('payment_attempts')
          .update({ razorpay_payment_id: String(paymentEntity.id), status: 'authorized' })
          .eq('razorpay_order_id', String(paymentEntity.order_id))
          .in('status', ['created', 'pending']);
      } else if (eventType === 'payment.failed' && paymentEntity?.order_id) {
        await adminClient.rpc('record_failed_razorpay_payment', {
          p_razorpay_order_id: String(paymentEntity.order_id),
          p_razorpay_payment_id: paymentEntity.id ? String(paymentEntity.id) : null,
          p_reason: String(paymentEntity.error_description || paymentEntity.error_reason || 'Payment failed'),
        });
      } else if ((eventType === 'refund.created' || eventType === 'refund.processed') && refundEntity?.payment_id && refundEntity?.id) {
        await adminClient.rpc('record_razorpay_refund', {
          p_razorpay_payment_id: String(refundEntity.payment_id),
          p_razorpay_refund_id: String(refundEntity.id),
          p_amount_paise: Number(refundEntity.amount || 0),
          p_refund_status: refundEntity.status === 'processed' || eventType === 'refund.processed' ? 'processed' : 'pending',
          p_reason: String(refundEntity.notes?.reason || 'Razorpay webhook refund update'),
          p_actor_user_id: null,
        });
      } else {
        await adminClient
          .from('payment_webhook_events')
          .update({ processing_status: 'ignored', processed_at: new Date().toISOString() })
          .eq('event_id', eventId);
        return jsonResponse({ ok: true, ignored: true, event_type: eventType }, 200, req);
      }

      await adminClient
        .from('payment_webhook_events')
        .update({ processing_status: 'processed', error_message: null, processed_at: new Date().toISOString() })
        .eq('event_id', eventId);

      return jsonResponse({ ok: true, event_id: eventId, event_type: eventType }, 200, req);
    } catch (procErr) {
      await adminClient
        .from('payment_webhook_events')
        .update({
          processing_status: 'failed',
          error_message: procErr instanceof Error ? procErr.message : 'Webhook processing failed',
          processed_at: new Date().toISOString(),
        })
        .eq('event_id', eventId);
      return jsonResponse({ error: procErr instanceof Error ? procErr.message : 'Webhook error' }, 500, req);
    }
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Invalid webhook payload' }, 400, req);
  }
});
