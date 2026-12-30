import { requireSupabase } from './supabaseClient';
import { extractEdgeFunctionError, isMissingDatabaseObjectError } from '../utils/formatters';

function isAuthErrorStatusOrMessage(error, msg = '') {
  const status = error?.context?.status;
  const lower = String(msg || error?.message || '').toLowerCase();
  return (
    status === 401 ||
    lower.includes('invalid or expired session') ||
    lower.includes('invalid session') ||
    lower.includes('authentication required') ||
    lower.includes('jwt expired')
  );
}

async function getValidAccessToken(client, { forceRefresh = false } = {}) {
  if (!client?.auth || typeof client.auth.getSession !== 'function') {
    return { supported: false, token: null };
  }

  let session = null;
  if (!forceRefresh) {
    const { data: sessionData } = await client.auth.getSession().catch(() => ({ data: null }));
    session = sessionData?.session || null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const needsRefresh =
    forceRefresh ||
    !session?.access_token ||
    (session?.expires_at && session.expires_at - nowSec < 120);

  if (needsRefresh && typeof client.auth.refreshSession === 'function') {
    const { data: refreshed } = await client.auth.refreshSession().catch(() => ({ data: null }));
    if (refreshed?.session?.access_token) {
      session = refreshed.session;
    } else if (forceRefresh) {
      session = null;
    }
  }

  return { supported: true, token: session?.access_token || null };
}

function createSessionExpiredError() {
  const err = new Error('Your login session expired. Please sign in again to continue payment.');
  err.code = 'SESSION_EXPIRED';
  return err;
}

async function invokeEdgeFunction(client, functionName, body, fallbackMessage) {
  const initialAuth = await getValidAccessToken(client, { forceRefresh: false });
  if (initialAuth.supported && !initialAuth.token) {
    if (typeof client.auth?.signOut === 'function') {
      await client.auth.signOut().catch(() => {});
    }
    throw createSessionExpiredError();
  }

  const callWithToken = async (token) => {
    const invokeOptions = token
      ? { body, headers: { Authorization: `Bearer ${token}` } }
      : { body };
    return client.functions.invoke(functionName, invokeOptions);
  };

  let { data, error } = await callWithToken(initialAuth.token);
  if (!error && !data?.error) {
    return data;
  }

  let message = error
    ? await extractEdgeFunctionError(error, fallbackMessage)
    : String(data?.error || fallbackMessage);

  if (initialAuth.supported && isAuthErrorStatusOrMessage(error, message)) {
    const refreshedAuth = await getValidAccessToken(client, { forceRefresh: true });
    if (refreshedAuth.token && refreshedAuth.token !== initialAuth.token) {
      const retryRes = await callWithToken(refreshedAuth.token);
      if (!retryRes.error && !retryRes.data?.error) {
        return retryRes.data;
      }
      error = retryRes.error;
      data = retryRes.data;
      message = error
        ? await extractEdgeFunctionError(error, fallbackMessage)
        : String(data?.error || fallbackMessage);
    }

    if (isAuthErrorStatusOrMessage(error, message)) {
      if (typeof client.auth?.signOut === 'function') {
        await client.auth.signOut().catch(() => {});
      }
      throw createSessionExpiredError();
    }
  }

  throw new Error(message);
}

let razorpayScriptPromise = null;

export function loadRazorpayCheckoutScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout requires a browser environment.'));
  }
  if (window.Razorpay) {
    return Promise.resolve(window.Razorpay);
  }
  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => {
        if (window.Razorpay) resolve(window.Razorpay);
        else reject(new Error('Razorpay SDK loaded without global constructor.'));
      };
      script.onerror = () => {
        razorpayScriptPromise = null;
        reject(new Error('Failed to load Razorpay Checkout script. Please check your network connection.'));
      };
      document.body.appendChild(script);
    });
  }
  return razorpayScriptPromise;
}

export function buildRazorpayCheckoutOptions({
  rzpInit,
  storeName = 'Bite & Bliss',
  description = '',
  prefill = {},
  handler,
  ondismiss,
}) {
  const methods = rzpInit?.enabled_methods || { upi: true, card: true, netbanking: true, wallet: false };
  const instruments = [];
  if (methods.upi !== false) instruments.push({ method: 'upi' });
  if (methods.card !== false) instruments.push({ method: 'card' });
  if (methods.netbanking !== false) instruments.push({ method: 'netbanking' });
  if (methods.wallet) instruments.push({ method: 'wallet' });

  const options = {
    key: rzpInit.key_id,
    amount: rzpInit.amount,
    currency: rzpInit.currency || 'INR',
    name: rzpInit.store_name || storeName,
    description: description || `Order ${rzpInit.order_number || ''}`.trim(),
    order_id: rzpInit.razorpay_order_id,
    prefill: rzpInit.prefill || prefill,
    theme: {
      color: '#C9A45C',
      backdrop_color: 'rgba(8, 8, 7, 0.82)',
    },
    handler,
    modal: {
      backdropclose: false,
      ondismiss,
    },
  };

  if (instruments.length > 0) {
    options.config = {
      display: {
        blocks: {
          payment_methods: {
            name: 'Pay Using',
            instruments,
          },
        },
        sequence: ['block.payment_methods'],
        preferences: {
          show_default_blocks: false,
        },
      },
    };
  }

  return options;
}

export async function createRazorpayOrder(payload) {
  const client = requireSupabase();
  const data = await invokeEdgeFunction(
    client,
    'razorpay-create-order',
    payload,
    'Unable to initialize Razorpay order on server.'
  );
  const keyId = String(data?.key_id || '');
  if (!keyId.startsWith('rzp_live_') && !keyId.startsWith('rzp_test_')) {
    throw new Error('Invalid Razorpay Key ID returned by server.');
  }
  return data;
}

export async function verifyRazorpayPayment({
  orderId,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
}) {
  const client = requireSupabase();
  return invokeEdgeFunction(
    client,
    'razorpay-verify-payment',
    {
      action: 'verify',
      order_id: orderId,
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: razorpaySignature,
    },
    'Server payment verification failed.'
  );
}

export async function reportRazorpayFailure({ orderId, razorpayOrderId, reason }) {
  if (!orderId || !razorpayOrderId) return null;
  const client = requireSupabase();
  try {
    return await invokeEdgeFunction(
      client,
      'razorpay-verify-payment',
      {
        action: 'mark_failed',
        order_id: orderId,
        razorpay_order_id: razorpayOrderId,
        reason,
      },
      'Unable to record failed payment.'
    );
  } catch {
    return null;
  }
}

function isLegacyDemoPayment(row) {
  const payId = String(row?.razorpay_payment_id || '').toUpperCase();
  const ordId = String(row?.razorpay_order_id || '').toUpperCase();
  const orderNum = String(row?.order?.order_number || '').toUpperCase();
  return payId.startsWith('DEMO-') || ordId.startsWith('DEMO-') || orderNum.startsWith('BB-DEMO-');
}

export async function fetchOrderPayments(orderId) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('payments')
    .select('*, payment_attempts(*), payment_refunds(*)')
    .eq('order_id', orderId)
    .order('created_at', { ascending: false });
  if (error) {
    if (isMissingDatabaseObjectError(error) || String(error.code || '') === '42501') {
      return [];
    }
    throw error;
  }
  return (data || []).filter((row) => !isLegacyDemoPayment(row));
}

export async function fetchAdminPaymentLedger({
  status = '',
  method = '',
  refundStatus = '',
  search = '',
  fromDate = '',
  toDate = '',
} = {}) {
  const client = requireSupabase();
  let query = client
    .from('payments')
    .select(`
      *,
      order:orders(id, order_number, order_status, payment_status, fulfilment_type, customer_name_snapshot, customer_email_snapshot, customer_phone_snapshot, total_amount),
      payment_attempts(id, attempt_number, status, error_description, created_at),
      payment_refunds(id, razorpay_refund_id, amount, status, reason, created_at)
    `)
    .order('created_at', { ascending: false });

  if (status) query = query.eq('status', status);
  if (method) query = query.eq('provider', method);
  if (refundStatus) query = query.eq('refund_status', refundStatus);
  if (fromDate) query = query.gte('created_at', `${fromDate}T00:00:00Z`);
  if (toDate) query = query.lte('created_at', `${toDate}T23:59:59Z`);

  const { data, error } = await query;
  if (error) {
    if (isMissingDatabaseObjectError(error)) {
      let orderQuery = client
        .from('orders')
        .select(
          'id, order_number, order_status, payment_status, payment_method, fulfilment_type, customer_name_snapshot, customer_email_snapshot, customer_phone_snapshot, total_amount, created_at'
        )
        .order('created_at', { ascending: false })
        .limit(200);

      if (status) orderQuery = orderQuery.eq('payment_status', status);
      if (method) orderQuery = orderQuery.eq('payment_method', method);
      if (fromDate) orderQuery = orderQuery.gte('created_at', `${fromDate}T00:00:00Z`);
      if (toDate) orderQuery = orderQuery.lte('created_at', `${toDate}T23:59:59Z`);

      const { data: orderRows, error: orderErr } = await orderQuery;
      if (orderErr) throw orderErr;

      let mapped = (orderRows || [])
        .filter((o) => !String(o.order_number || '').toUpperCase().startsWith('BB-DEMO-'))
        .map((o) => ({
        id: `order-fallback-${o.id}`,
        order_id: o.id,
        provider: o.payment_method || 'cod',
        method: o.payment_method || 'cod',
        razorpay_order_id: null,
        razorpay_payment_id: null,
        amount: o.total_amount,
        refunded_amount: 0,
        refund_status: o.payment_status === 'refunded' ? 'full' : 'none',
        status: o.payment_status || 'pending',
        verification_status: 'order_record_only',
        failure_reason: null,
        created_at: o.created_at,
        isOrderFallback: true,
        order: {
          id: o.id,
          order_number: o.order_number,
          order_status: o.order_status,
          payment_status: o.payment_status,
          fulfilment_type: o.fulfilment_type,
          customer_name_snapshot: o.customer_name_snapshot,
          customer_email_snapshot: o.customer_email_snapshot,
          customer_phone_snapshot: o.customer_phone_snapshot,
          total_amount: o.total_amount,
        },
      }));

      if (refundStatus) {
        mapped = mapped.filter((p) => p.refund_status === refundStatus);
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        mapped = mapped.filter((p) => {
          const hay = `${p.order?.order_number || ''} ${p.order?.customer_name_snapshot || ''} ${p.order?.customer_email_snapshot || ''}`.toLowerCase();
          return hay.includes(q);
        });
      }
      return { rows: mapped, missingPaymentsMigration: true };
    }
    throw error;
  }

  let rows = (data || []).filter((row) => !isLegacyDemoPayment(row));
  if (search.trim()) {
    const q = search.trim().toLowerCase();
    rows = rows.filter((p) => {
      const hay = `${p.razorpay_order_id || ''} ${p.razorpay_payment_id || ''} ${p.order?.order_number || ''} ${p.order?.customer_name_snapshot || ''} ${p.order?.customer_email_snapshot || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }
  return { rows, missingPaymentsMigration: false };
}

export async function fetchAdminPayments(filters = {}) {
  const { rows } = await fetchAdminPaymentLedger(filters);
  return rows;
}

export async function fetchWebhookEvents(limit = 50) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('payment_webhook_events')
    .select('id, event_id, event_type, razorpay_order_id, razorpay_payment_id, signature_verified, processing_status, error_message, processed_at, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    if (isMissingDatabaseObjectError(error) || String(error.code || '') === '42501') {
      return [];
    }
    throw error;
  }
  return data || [];
}

export async function reconcileAdminPayment(paymentId) {
  const client = requireSupabase();
  return invokeEdgeFunction(
    client,
    'razorpay-admin-actions',
    { action: 'reconcile_payment', payment_id: paymentId },
    'Failed to reconcile payment.'
  );
}

export async function initiateAdminRefund({ paymentId, amount, reason }) {
  const client = requireSupabase();
  return invokeEdgeFunction(
    client,
    'razorpay-admin-actions',
    { action: 'initiate_refund', payment_id: paymentId, amount: Number(amount), reason },
    'Failed to initiate refund.'
  );
}
