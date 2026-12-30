const encoder = new TextEncoder();

export type RazorpayMode = 'live' | 'test';

export function resolveRazorpayCredentials({
  configuredMode,
  paymentMode,
}: {
  configuredMode?: string | null;
  paymentMode?: string | null;
} = {}): { keyId: string; keySecret: string; mode: RazorpayMode } {
  const defaultKeyId = (Deno.env.get('RAZORPAY_KEY_ID') ?? '').trim();
  const defaultKeySecret = (Deno.env.get('RAZORPAY_KEY_SECRET') ?? '').trim();
  const liveKeyId = (Deno.env.get('RAZORPAY_LIVE_KEY_ID') ?? '').trim();
  const liveKeySecret = (Deno.env.get('RAZORPAY_LIVE_KEY_SECRET') ?? '').trim();
  const testKeyId = (Deno.env.get('RAZORPAY_TEST_KEY_ID') ?? '').trim();
  const testKeySecret = (Deno.env.get('RAZORPAY_TEST_KEY_SECRET') ?? '').trim();

  const rawMode = String(paymentMode || configuredMode || '').trim().toLowerCase();
  const targetMode: RazorpayMode =
    rawMode === 'test' || rawMode === 'live'
      ? rawMode
      : defaultKeyId.startsWith('rzp_test_')
      ? 'test'
      : 'live';

  if (targetMode === 'test') {
    if (testKeyId && testKeySecret) {
      if (!testKeyId.startsWith('rzp_test_')) {
        throw new Error('RAZORPAY_TEST_KEY_ID must start with rzp_test_.');
      }
      return { keyId: testKeyId, keySecret: testKeySecret, mode: 'test' };
    }
    if (defaultKeyId && defaultKeySecret) {
      if (!defaultKeyId.startsWith('rzp_test_')) {
        throw new Error(
          'Razorpay is set to Test Mode in Admin Settings, but server RAZORPAY_KEY_ID is not a Test key (rzp_test_*). Update Supabase secrets or switch Admin Settings to Live Mode.'
        );
      }
      return { keyId: defaultKeyId, keySecret: defaultKeySecret, mode: 'test' };
    }
    throw new Error('Razorpay Test Mode API secrets are not configured on the server.');
  }

  if (liveKeyId && liveKeySecret) {
    if (!liveKeyId.startsWith('rzp_live_')) {
      throw new Error('RAZORPAY_LIVE_KEY_ID must start with rzp_live_.');
    }
    return { keyId: liveKeyId, keySecret: liveKeySecret, mode: 'live' };
  }
  if (defaultKeyId && defaultKeySecret) {
    if (!defaultKeyId.startsWith('rzp_live_')) {
      throw new Error(
        'Razorpay is set to Live Mode in Admin Settings, but server RAZORPAY_KEY_ID is not a Live key (rzp_live_*). Update Supabase secrets or switch Admin Settings to Test Mode.'
      );
    }
    return { keyId: defaultKeyId, keySecret: defaultKeySecret, mode: 'live' };
  }
  throw new Error('Razorpay Live Mode API secrets are not configured on the server.');
}

export function resolveRazorpayWebhookSecrets(): string[] {
  return Array.from(
    new Set(
      [
        Deno.env.get('RAZORPAY_LIVE_WEBHOOK_SECRET') ?? '',
        Deno.env.get('RAZORPAY_TEST_WEBHOOK_SECRET') ?? '',
        Deno.env.get('RAZORPAY_WEBHOOK_SECRET') ?? '',
      ]
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
}

export async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const left = String(a || '').trim().toLowerCase();
  const right = String(b || '').trim().toLowerCase();
  if (!left || left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyCheckoutSignature({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  keySecret,
}: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  keySecret: string;
}): Promise<boolean> {
  const expected = await hmacSha256Hex(keySecret, `${razorpayOrderId}|${razorpayPaymentId}`);
  return timingSafeEqualHex(expected, razorpaySignature);
}

export async function verifyWebhookSignature({
  rawBody,
  signature,
  webhookSecret,
}: {
  rawBody: string;
  signature: string;
  webhookSecret: string;
}): Promise<boolean> {
  const expected = await hmacSha256Hex(webhookSecret, rawBody);
  return timingSafeEqualHex(expected, signature);
}

export async function callRazorpayApi({
  path,
  method = 'GET',
  body,
  keyId,
  keySecret,
}: {
  path: string;
  method?: string;
  body?: Record<string, unknown>;
  keyId: string;
  keySecret: string;
}) {
  const credentials = btoa(`${keyId}:${keySecret}`);
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const desc = data?.error?.description || data?.error?.reason || `Razorpay API error (${res.status})`;
    throw new Error(desc);
  }
  return data;
}

export async function sendTransactionalOrderEmail({
  adminClient,
  toEmail,
  subject,
  html,
}: {
  adminClient: { from: (table: string) => { select: (cols: string) => { eq: (col: string, val: string) => { maybeSingle: () => Promise<{ data: Record<string, unknown> | null }> } } } };
  toEmail: string | null | undefined;
  subject: string;
  html: string;
}) {
  if (!toEmail) return { skipped: true, reason: 'no_recipient' };
  const resendApiKey = Deno.env.get('RESEND_API_KEY') || '';
  if (!resendApiKey) return { skipped: true, reason: 'email_provider_not_configured' };

  const { data: settings } = await adminClient
    .from('business_settings')
    .select('email_notifications_enabled, email_sender_name, email_sender_address, store_name')
    .eq('singleton_key', 'default')
    .maybeSingle();

  if (!settings?.email_notifications_enabled) {
    return { skipped: true, reason: 'email_notifications_disabled' };
  }

  const fromAddr = String(settings.email_sender_address || Deno.env.get('EMAIL_FROM') || '').trim();
  if (!fromAddr) return { skipped: true, reason: 'missing_sender_address' };
  const fromName = String(settings.email_sender_name || settings.store_name || 'Bite & Bliss').trim();

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${fromName} <${fromAddr}>`,
        to: [toEmail],
        subject,
        html,
      }),
    });
    return { sent: res.ok, status: res.status };
  } catch (err) {
    return { sent: false, error: err instanceof Error ? err.message : 'Email dispatch failed' };
  }
}
