// Supabase Edge Function: admin-provision-staff
// Deploy with: supabase functions deploy admin-provision-staff
// Requires SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in Supabase Function Secrets.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return new Response(JSON.stringify({ error: 'Server environment secrets are not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 1. Verify caller identity & staff.manage permission using caller's JWT
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: callerData, error: callerErr } = await userClient.auth.getUser();
    if (callerErr || !callerData?.user) {
      return new Response(JSON.stringify({ error: 'Invalid or expired session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: hasPerm, error: permErr } = await userClient.rpc('has_permission', {
      p_permission: 'staff.manage',
    });

    if (permErr || !hasPerm) {
      return new Response(JSON.stringify({ error: 'Forbidden: staff.manage permission required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 2. Validate request body
    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const fullName = String(body.full_name || '').trim();
    const phone = body.phone ? String(body.phone).trim() : null;
    const roleCode = String(body.role_code || '').trim();
    const mode = body.mode === 'invite' ? 'invite' : 'create';
    const password = body.password ? String(body.password) : '';

    if (!email || !fullName || !roleCode || roleCode === 'customer') {
      return new Response(JSON.stringify({ error: 'Valid email, full name, and staff role are required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (mode === 'create' && password.length < 8) {
      return new Response(JSON.stringify({ error: 'Initial password must be at least 8 characters' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 3. Provision auth.users securely with service role client
    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    let createdUserId = null;

    if (mode === 'invite') {
      const { data: invData, error: invErr } = await adminClient.auth.admin.inviteUserByEmail(email, {
        data: { full_name: fullName, phone, signup_source: 'admin_staff_invite' },
      });
      if (invErr) throw invErr;
      createdUserId = invData.user?.id;
    } else {
      const { data: usrData, error: usrErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, phone, signup_source: 'admin_staff_create' },
      });
      if (usrErr) throw usrErr;
      createdUserId = usrData.user?.id;
    }

    if (!createdUserId) {
      throw new Error('User provisioning did not return a user ID');
    }

    // 4. Ensure profile & replace default customer role with requested staff role
    await adminClient
      .from('profiles')
      .upsert({ id: createdUserId, full_name: fullName, email, phone, is_active: true });

    const { data: roleRow, error: roleErr } = await adminClient
      .from('roles')
      .select('id')
      .eq('code', roleCode)
      .single();

    if (roleErr || !roleRow) {
      throw new Error(`Role "${roleCode}" not found`);
    }

    // Remove auto-assigned customer role if present
    const { data: custRole } = await adminClient.from('roles').select('id').eq('code', 'customer').maybeSingle();
    if (custRole?.id && roleCode !== 'customer') {
      await adminClient.from('user_roles').delete().eq('user_id', createdUserId).eq('role_id', custRole.id);
    }

    await adminClient
      .from('user_roles')
      .upsert({ user_id: createdUserId, role_id: roleRow.id, assigned_by: callerData.user.id });

    await adminClient.from('audit_logs').insert({
      actor_user_id: callerData.user.id,
      action: mode === 'invite' ? 'staff.invited' : 'staff.created',
      entity_type: 'profiles',
      entity_id: createdUserId,
      after_data: { email, full_name: fullName, role_code: roleCode, mode },
    });

    return new Response(
      JSON.stringify({ ok: true, user_id: createdUserId, email, role_code: roleCode, mode }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Staff provisioning failed' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
