import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

export async function authenticateEdgeRequest(req: Request) {
  const authHeader = req.headers.get('Authorization') || '';
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return { error: 'Supabase server environment variables are missing', status: 500 as const };
  }
  if (!jwt || jwt === supabaseAnonKey || jwt.startsWith('sb_publishable_')) {
    return { error: 'Authentication required. Please sign in again.', status: 401 as const };
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });
  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  const { data: userData, error: userErr } = await adminClient.auth.getUser(jwt);
  if (userErr || !userData?.user) {
    return { error: 'Invalid or expired session', status: 401 as const };
  }

  return { user: userData.user, userClient, adminClient, jwt };
}
