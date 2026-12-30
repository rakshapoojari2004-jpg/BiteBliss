// Supabase Edge Function: razorpay-create-order
// Creates (or retries) an internal order and generates a Razorpay Order ID via server-only API secrets.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { buildCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { callRazorpayApi, resolveRazorpayCredentials } from '../_shared/razorpay.ts';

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
      return jsonResponse({ error: 'Supabase server environment variables are missing' }, 500, req);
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
    const existingOrderId = body.existing_order_id ? String(body.existing_order_id) : null;

    // Verify gateway is enabled in business_settings
    const { data: settings, error: settingsErr } = await adminClient
      .from('business_settings')
      .select('store_name, razorpay_enabled, razorpay_mode, razorpay_methods_json, currency_code')
      .eq('singleton_key', 'default')
      .maybeSingle();

    if (settingsErr && String(settingsErr.message || '').includes('does not exist')) {
      return jsonResponse(
        {
          error:
            'Database Phase 4 columns are missing. Execute database_phase2_migration.sql, database_phase3_migration.sql, and database_phase4_migration.sql in Supabase SQL Editor.',
        },
        400,
        req
      );
    }

    if (settings && settings.razorpay_enabled === false) {
      return jsonResponse({ error: 'Online payments via Razorpay are currently disabled in Admin Settings.' }, 400, req);
    }

    let razorpayKeyId = '';
    let razorpayKeySecret = '';
    let resolvedMode: 'live' | 'test' = 'live';
    try {
      const creds = resolveRazorpayCredentials({ configuredMode: settings?.razorpay_mode });
      razorpayKeyId = creds.keyId;
      razorpayKeySecret = creds.keySecret;
      resolvedMode = creds.mode;
    } catch (credErr) {
      return jsonResponse(
        { error: credErr instanceof Error ? credErr.message : 'Razorpay credentials are not configured' },
        503,
        req
      );
    }

    let orderId = '';
    let orderNumber = '';
    let totalAmount = 0;
    let currency = settings?.currency_code || 'INR';
    let customerId: string | null = null;
    let custName = '';
    let custEmail = '';
    let custPhone = '';

    if (existingOrderId) {
      // Retry payment on an existing payment_pending / payment_failed order owned by caller
      const { data: existingOrder, error: ordErr } = await adminClient
        .from('orders')
        .select('*, customer:customers(id, profile_id)')
        .eq('id', existingOrderId)
        .single();

      if (ordErr || !existingOrder) {
        return jsonResponse({ error: 'Order not found' }, 404, req);
      }
      if (existingOrder.customer?.profile_id !== userData.user.id) {
        return jsonResponse({ error: 'Forbidden: you do not own this order' }, 403, req);
      }
      if (existingOrder.payment_status === 'paid') {
        return jsonResponse({ error: 'This order is already paid' }, 400, req);
      }
      if (!['payment_pending', 'payment_failed', 'placed'].includes(existingOrder.order_status)) {
        return jsonResponse({ error: `Cannot initiate payment for order in status ${existingOrder.order_status}` }, 400, req);
      }

      orderId = existingOrder.id;
      orderNumber = existingOrder.order_number;
      totalAmount = Number(existingOrder.total_amount);
      currency = existingOrder.currency_code || 'INR';
      customerId = existingOrder.customer_id;
      custName = existingOrder.customer_name_snapshot || '';
      custEmail = existingOrder.customer_email_snapshot || '';
      custPhone = existingOrder.customer_phone_snapshot || '';
    } else {
      // Create internal order atomically via user JWT so server-side RPC enforces auth, pricing, coupons, GST & stock
      const { data: placed, error: placeErr } = await userClient.rpc('place_customer_order', {
        p_payload: {
          ...body,
          payment_method: 'razorpay',
          awaiting_gateway_payment: true,
        },
      });
      if (placeErr || !placed?.order_id) {
        return jsonResponse({ error: placeErr?.message || 'Unable to initialize order' }, 400, req);
      }

      const { data: orderRow } = await adminClient
        .from('orders')
        .select('id, order_number, customer_id, customer_name_snapshot, customer_email_snapshot, customer_phone_snapshot, total_amount, currency_code')
        .eq('id', placed.order_id)
        .single();

      orderId = placed.order_id;
      orderNumber = placed.order_number;
      totalAmount = Number(orderRow?.total_amount ?? placed.total_amount);
      currency = orderRow?.currency_code || 'INR';
      customerId = orderRow?.customer_id || null;
      custName = orderRow?.customer_name_snapshot || String(body.customer_name || '');
      custEmail = orderRow?.customer_email_snapshot || String(body.customer_email || '');
      custPhone = orderRow?.customer_phone_snapshot || String(body.customer_phone || '');
    }

    const amountPaise = Math.round(totalAmount * 100);
    if (amountPaise <= 0) {
      return jsonResponse({ error: 'Invalid payable amount for online payment' }, 400, req);
    }

    const rzpOrder = await callRazorpayApi({
      path: '/orders',
      method: 'POST',
      keyId: razorpayKeyId,
      keySecret: razorpayKeySecret,
      body: {
        amount: amountPaise,
        currency,
        receipt: orderNumber,
        notes: {
          internal_order_id: orderId,
          order_number: orderNumber,
          user_id: userData.user.id,
          razorpay_mode: resolvedMode,
        },
      },
    });

    // Upsert payment & insert attempt record
    const { data: existingPayment } = await adminClient
      .from('payments')
      .select('id, metadata_json')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    let paymentId = existingPayment?.id || null;
    if (paymentId) {
      await adminClient
        .from('payments')
        .update({
          razorpay_order_id: rzpOrder.id,
          amount: totalAmount,
          currency,
          status: 'pending',
          verification_status: 'unverified',
          failure_reason: null,
          metadata_json: { ...(existingPayment?.metadata_json || {}), razorpay_mode: resolvedMode },
        })
        .eq('id', paymentId);
    } else {
      const { data: insertedPay, error: payErr } = await adminClient
        .from('payments')
        .insert({
          order_id: orderId,
          customer_id: customerId,
          user_id: userData.user.id,
          provider: 'razorpay',
          method: 'razorpay',
          razorpay_order_id: rzpOrder.id,
          amount: totalAmount,
          currency,
          status: 'pending',
          verification_status: 'unverified',
          metadata_json: { razorpay_mode: resolvedMode },
        })
        .select('id')
        .single();
      if (payErr) throw payErr;
      paymentId = insertedPay.id;
    }

    const { count: prevAttempts } = await adminClient
      .from('payment_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('order_id', orderId);

    const { data: attemptRow, error: attErr } = await adminClient
      .from('payment_attempts')
      .insert({
        payment_id: paymentId,
        order_id: orderId,
        user_id: userData.user.id,
        attempt_number: (prevAttempts || 0) + 1,
        provider: 'razorpay',
        razorpay_order_id: rzpOrder.id,
        amount: totalAmount,
        currency,
        status: 'created',
      })
      .select('id')
      .single();
    if (attErr) throw attErr;

    return jsonResponse(
      {
        key_id: razorpayKeyId,
        razorpay_mode: resolvedMode,
        razorpay_order_id: rzpOrder.id,
        amount: amountPaise,
        currency,
        order_id: orderId,
        order_number: orderNumber,
        payment_id: paymentId,
        payment_attempt_id: attemptRow.id,
        prefill: {
          name: custName,
          email: custEmail,
          contact: custPhone,
        },
        store_name: settings?.store_name || 'Bite & Bliss',
        enabled_methods: settings?.razorpay_methods_json || {
          upi: true,
          card: true,
          netbanking: true,
          wallet: false,
        },
      },
      200,
      req
    );
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to create Razorpay order' },
      400,
      req
    );
  }
});
