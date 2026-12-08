export function buildCorsHeaders(req?: Request) {
  const allowedOrigin = Deno.env.get('APP_URL') || Deno.env.get('VITE_APP_URL') || '*';
  const requestOrigin = req?.headers.get('origin') || '';
  let originHeader = allowedOrigin === '*' ? '*' : allowedOrigin.replace(/\/+$/, '');

  if (allowedOrigin !== '*' && requestOrigin) {
    const allowedList = allowedOrigin
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean);
    if (allowedList.includes(requestOrigin.replace(/\/+$/, ''))) {
      originHeader = requestOrigin;
    }
  }

  return {
    'Access-Control-Allow-Origin': originHeader,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-razorpay-signature, x-razorpay-event-id',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
}

export function jsonResponse(body: unknown, status = 200, req?: Request) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...buildCorsHeaders(req),
      'Content-Type': 'application/json',
    },
  });
}
