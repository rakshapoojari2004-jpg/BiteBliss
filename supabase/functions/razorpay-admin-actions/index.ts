// Supabase Edge Function: razorpay-admin-actions
// Admin operations: payment reconciliation against Razorpay API, refund initiation, and invoice issuance.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { buildCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { callRazorpayApi, resolveRazorpayCredentials } from '../_shared/razorpay.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return jsonResponse({ error: 'Authentication required' }, 401, req);

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) return jsonResponse({ error: 'Invalid session' }, 401, req);

    const { data: canManageOrders } = await userClient.rpc('has_permission', { p_permission: 'orders.manage' });
    if (!canManageOrders) {
      return jsonResponse({ error: 'Forbidden: orders.manage permission required' }, 403, req);
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '').trim();

    if (action === 'issue_invoice') {
      const orderId = String(body.order_id || '').trim();
      if (!orderId) return jsonResponse({ error: 'order_id is required' }, 400, req);
      const { data, error } = await adminClient.rpc('issue_order_invoice', {
        p_order_id: orderId,
        p_actor_id: userData.user.id,
        p_notes: body.notes ? String(body.notes) : null,
      });
      if (error) throw error;
      return jsonResponse({ invoice: data }, 200, req);
    }

    const { data: settings } = await adminClient
      .from('business_settings')
      .select('razorpay_mode')
      .eq('singleton_key', 'default')
      .maybeSingle();

    const resolvePayCreds = (paymentMode?: string | null) =>
      resolveRazorpayCredentials({
        configuredMode: settings?.razorpay_mode,
        paymentMode,
      });

    if (action === 'reconcile_payment') {
      const paymentId = String(body.payment_id || '').trim();
      if (!paymentId) return jsonResponse({ error: 'payment_id is required' }, 400, req);

      const { data: payRow, error: payErr } = await adminClient
        .from('payments')
        .select('*')
        .eq('id', paymentId)
        .single();
      if (payErr || !payRow) return jsonResponse({ error: 'Payment record not found' }, 404, req);
      if (!payRow.razorpay_order_id) {
        return jsonResponse({ error: 'This payment has no Razorpay Order ID to reconcile' }, 400, req);
      }

      const { keyId: razorpayKeyId, keySecret: razorpayKeySecret } = resolvePayCreds(
        payRow.metadata_json?.razorpay_mode
      );

      const listRes = await callRazorpayApi({
        path: `/orders/${encodeURIComponent(payRow.razorpay_order_id)}/payments`,
        method: 'GET',
        keyId: razorpayKeyId,
        keySecret: razorpayKeySecret,
      });

      const items = Array.isArray(listRes?.items) ? listRes.items : [];
      const captured = items.find((p: Record<string, unknown>) => p.status === 'captured');

      if (captured) {
        const { data: confirmed, error: confErr } = await adminClient.rpc('confirm_verified_razorpay_payment', {
          p_razorpay_order_id: payRow.razorpay_order_id,
          p_razorpay_payment_id: String(captured.id),
          p_amount_paise: Number(captured.amount),
          p_currency: String(captured.currency || 'INR').toUpperCase(),
          p_method: String(captured.method || 'razorpay'),
          p_source: 'admin_reconciliation',
          p_actor_user_id: userData.user.id,
          p_raw_meta: { reconciled_by: userData.user.id },
        });
        if (confErr) throw confErr;

        await adminClient.from('payments').update({ reconciled_at: new Date().toISOString() }).eq('id', payRow.id);
        return jsonResponse({ reconciled: true, status: 'paid', ...confirmed }, 200, req);
      }

      const failed = items.find((p: Record<string, unknown>) => p.status === 'failed');
      if (failed && payRow.status !== 'paid') {
        await adminClient.rpc('record_failed_razorpay_payment', {
          p_razorpay_order_id: payRow.razorpay_order_id,
          p_razorpay_payment_id: String(failed.id),
          p_reason: String(failed.error_description || 'Failed at Razorpay during reconciliation'),
        });
      }

      await adminClient.from('payments').update({ reconciled_at: new Date().toISOString() }).eq('id', payRow.id);
      return jsonResponse({ reconciled: true, status: payRow.status, gateway_payments_found: items.length }, 200, req);
    }

    if (action === 'initiate_refund') {
      const paymentId = String(body.payment_id || '').trim();
      const amount = Number(body.amount || 0);
      const reason = String(body.reason || 'Admin initiated refund').trim();

      if (!paymentId || amount <= 0) {
        return jsonResponse({ error: 'Valid payment_id and positive refund amount are required' }, 400, req);
      }

      const { data: payRow, error: payErr } = await adminClient.from('payments').select('*').eq('id', paymentId).single();
      if (payErr || !payRow) return jsonResponse({ error: 'Payment record not found' }, 404, req);
      if (!payRow.razorpay_payment_id) {
        return jsonResponse({ error: 'Cannot issue gateway refund without a captured Razorpay Payment ID' }, 400, req);
      }

      const remaining = Number(payRow.amount) - Number(payRow.refunded_amount || 0);
      if (amount > remaining + 0.001) {
        return jsonResponse({ error: `Refund amount exceeds remaining refundable balance (₹${remaining.toFixed(2)})` }, 400, req);
      }

      const { keyId: razorpayKeyId, keySecret: razorpayKeySecret } = resolvePayCreds(
        payRow.metadata_json?.razorpay_mode
      );

      const amountPaise = Math.round(amount * 100);
      const rzpRefund = await callRazorpayApi({
        path: `/payments/${encodeURIComponent(payRow.razorpay_payment_id)}/refund`,
        method: 'POST',
        keyId: razorpayKeyId,
        keySecret: razorpayKeySecret,
        body: {
          amount: amountPaise,
          notes: { reason, initiated_by: userData.user.id, order_id: payRow.order_id },
        },
      });

      const { data: recorded, error: recErr } = await adminClient.rpc('record_razorpay_refund', {
        p_razorpay_payment_id: payRow.razorpay_payment_id,
        p_razorpay_refund_id: String(rzpRefund.id),
        p_amount_paise: Number(rzpRefund.amount || amountPaise),
        p_refund_status: rzpRefund.status === 'processed' ? 'processed' : 'pending',
        p_reason: reason,
        p_actor_user_id: userData.user.id,
      });
      if (recErr) throw recErr;

      await adminClient.from('audit_logs').insert({
        actor_user_id: userData.user.id,
        action: 'payment.refund_initiated',
        entity_type: 'payments',
        entity_id: payRow.id,
        after_data: { refund_id: rzpRefund.id, amount, reason },
      });

      return jsonResponse({ refund: rzpRefund, ...recorded }, 200, req);
    }

    return jsonResponse({ error: 'Unknown admin payment action' }, 400, req);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Admin payment action failed' }, 400, req);
  }
});
