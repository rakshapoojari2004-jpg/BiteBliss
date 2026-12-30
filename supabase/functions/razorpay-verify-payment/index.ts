// Supabase Edge Function: razorpay-verify-payment
// Verifies authenticated customer ownership, HMAC-SHA256 signature, and Razorpay Payments API state,
// then atomically confirms payment & issues immutable invoice via database RPC.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { buildCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import {
  callRazorpayApi,
  resolveRazorpayCredentials,
  sendTransactionalOrderEmail,
  verifyCheckoutSignature,
} from '../_shared/razorpay.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Authentication required' }, 401, req);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return jsonResponse({ error: 'Server payment verification configuration is incomplete' }, 500, req);
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return jsonResponse({ error: 'Invalid or expired session' }, 401, req);
    }

    const body = await req.json().catch(() => ({}));
    const orderId = String(body.order_id || '').trim();
    const razorpayOrderId = String(body.razorpay_order_id || '').trim();
    const razorpayPaymentId = String(body.razorpay_payment_id || '').trim();
    const razorpaySignature = String(body.razorpay_signature || '').trim();
    const action = String(body.action || 'verify').trim();

    if (!orderId || !razorpayOrderId) {
      return jsonResponse({ error: 'order_id and razorpay_order_id are required' }, 400, req);
    }

    // 1. Validate caller ownership & matching payment attempt
    const { data: orderRow, error: ordErr } = await adminClient
      .from('orders')
      .select('id, order_number, total_amount, currency_code, payment_status, order_status, customer:customers(profile_id)')
      .eq('id', orderId)
      .single();

    if (ordErr || !orderRow) {
      return jsonResponse({ error: 'Order not found' }, 404, req);
    }
    if (orderRow.customer?.profile_id !== userData.user.id) {
      return jsonResponse({ error: 'Forbidden: you do not own this order' }, 403, req);
    }

    const { data: paymentRow } = await adminClient
      .from('payments')
      .select('id, razorpay_order_id, status, metadata_json')
      .eq('order_id', orderId)
      .eq('razorpay_order_id', razorpayOrderId)
      .maybeSingle();

    if (!paymentRow) {
      return jsonResponse({ error: 'Matching payment attempt was not found' }, 404, req);
    }

    if (action === 'mark_failed' || action === 'cancelled') {
      const reason = String(body.reason || 'Payment cancelled or failed during checkout').slice(0, 400);
      await adminClient.rpc('record_failed_razorpay_payment', {
        p_razorpay_order_id: razorpayOrderId,
        p_razorpay_payment_id: razorpayPaymentId || null,
        p_reason: reason,
      });
      return jsonResponse({ verified: false, status: 'failed', reason }, 200, req);
    }

    if (!razorpayPaymentId || !razorpaySignature) {
      return jsonResponse({ error: 'razorpay_payment_id and razorpay_signature are required' }, 400, req);
    }

    const { data: settings } = await adminClient
      .from('business_settings')
      .select('razorpay_mode')
      .eq('singleton_key', 'default')
      .maybeSingle();

    let razorpayKeyId = '';
    let razorpayKeySecret = '';
    try {
      const creds = resolveRazorpayCredentials({
        configuredMode: settings?.razorpay_mode,
        paymentMode: paymentRow.metadata_json?.razorpay_mode,
      });
      razorpayKeyId = creds.keyId;
      razorpayKeySecret = creds.keySecret;
    } catch (credErr) {
      return jsonResponse(
        { error: credErr instanceof Error ? credErr.message : 'Server payment verification configuration is incomplete' },
        503,
        req
      );
    }

    // 2. Cryptographic HMAC-SHA256 signature verification
    const sigValid = await verifyCheckoutSignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      keySecret: razorpayKeySecret,
    });

    if (!sigValid) {
      await adminClient.rpc('record_failed_razorpay_payment', {
        p_razorpay_order_id: razorpayOrderId,
        p_razorpay_payment_id: razorpayPaymentId,
        p_reason: 'Signature verification failed',
      });
      return jsonResponse({ error: 'Invalid payment signature' }, 400, req);
    }

    // 3. Server-to-server Razorpay payment status, order_id, amount & currency verification
    let rzpPayment = await callRazorpayApi({
      path: `/payments/${encodeURIComponent(razorpayPaymentId)}`,
      method: 'GET',
      keyId: razorpayKeyId,
      keySecret: razorpayKeySecret,
    });

    if (rzpPayment.order_id !== razorpayOrderId) {
      return jsonResponse({ error: 'Razorpay payment does not belong to this order' }, 400, req);
    }

    const expectedPaise = Math.round(Number(orderRow.total_amount) * 100);
    if (Number(rzpPayment.amount) !== expectedPaise || String(rzpPayment.currency || '').toUpperCase() !== String(orderRow.currency_code || 'INR').toUpperCase()) {
      return jsonResponse({ error: 'Payment amount or currency mismatch against server order total' }, 400, req);
    }

    if (rzpPayment.status === 'authorized') {
      rzpPayment = await callRazorpayApi({
        path: `/payments/${encodeURIComponent(razorpayPaymentId)}/capture`,
        method: 'POST',
        keyId: razorpayKeyId,
        keySecret: razorpayKeySecret,
        body: { amount: expectedPaise, currency: orderRow.currency_code || 'INR' },
      });
    }

    if (rzpPayment.status !== 'captured') {
      if (rzpPayment.status === 'failed') {
        await adminClient.rpc('record_failed_razorpay_payment', {
          p_razorpay_order_id: razorpayOrderId,
          p_razorpay_payment_id: razorpayPaymentId,
          p_reason: rzpPayment.error_description || 'Payment failed at gateway',
        });
      }
      return jsonResponse(
        { verified: false, payment_status: rzpPayment.status, message: 'Payment is awaiting capture from gateway' },
        202,
        req
      );
    }

    // 4. Transactional DB update & immutable invoice generation
    const { data: confirmed, error: confErr } = await adminClient.rpc('confirm_verified_razorpay_payment', {
      p_razorpay_order_id: razorpayOrderId,
      p_razorpay_payment_id: razorpayPaymentId,
      p_amount_paise: Number(rzpPayment.amount),
      p_currency: String(rzpPayment.currency || 'INR').toUpperCase(),
      p_method: String(rzpPayment.method || 'razorpay'),
      p_source: 'checkout_verify',
      p_actor_user_id: userData.user.id,
      p_raw_meta: {
        method: rzpPayment.method || null,
        bank: rzpPayment.bank || null,
        wallet: rzpPayment.wallet || null,
        vpa: rzpPayment.vpa || null,
        card_network: rzpPayment.card?.network || null,
        card_last4: rzpPayment.card?.last4 || null,
      },
    });

    if (confErr) throw confErr;

    // 5. Post-commit best-effort confirmation email (outside DB lock, deduplicated atomically)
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
          html: `<p>Dear ${confirmed.customer_name || 'Guest'},</p><p>Thank you! Your payment for order <strong>${confirmed.order_number}</strong> (₹${Number(confirmed.total_amount || 0).toFixed(2)}) has been verified.</p><p>Reference: ${razorpayPaymentId}${confirmed.invoice_number ? ` • Invoice: ${confirmed.invoice_number}` : ''}</p><p><a href="${appUrl}/account/orders/${confirmed.order_id}">View your order &amp; receipt</a></p>`,
        });
      }
    }

    return jsonResponse({ verified: true, ...confirmed }, 200, req);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Payment verification failed' },
      400,
      req
    );
  }
});
