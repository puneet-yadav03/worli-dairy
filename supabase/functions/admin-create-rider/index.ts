import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { hmacSha256Hex, normalizeIndianPhone } from '../_shared/crypto.ts';
import { getAdminClient } from '../_shared/supabaseAdmin.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) return jsonResponse({ error: 'Unauthorized' }, 401);

    const admin = getAdminClient();
    const { data: callerAuth, error: callerErr } = await admin.auth.getUser(token);
    if (callerErr || !callerAuth.user) return jsonResponse({ error: 'Unauthorized' }, 401);

    const { data: callerProfile } = await admin
      .from('profiles')
      .select('role')
      .eq('id', callerAuth.user.id)
      .single();
    if (callerProfile?.role !== 'admin') {
      return jsonResponse({ error: 'Admin role required.' }, 403);
    }

    const body = await req.json();
    const phone = normalizeIndianPhone(String(body?.phone ?? ''));
    const name = String(body?.name ?? '').trim();
    const routeName = typeof body?.route_name === 'string' ? body.route_name.trim() : '';

    if (!phone) return jsonResponse({ error: 'Valid +91XXXXXXXXXX phone required.' }, 400);
    if (name.length < 2) return jsonResponse({ error: 'Rider name must be at least 2 characters.' }, 400);

    const { data: existing } = await admin
      .from('profiles')
      .select('id')
      .eq('phone', phone)
      .maybeSingle();
    if (existing) return jsonResponse({ error: 'A user with this phone already exists.' }, 409);

    const authSecret = Deno.env.get('AUTH_SECRET');
    if (!authSecret) return jsonResponse({ error: 'AUTH_SECRET missing.' }, 500);

    const email = `${phone.replace('+', '')}@worli.test`;
    const password = await hmacSha256Hex(phone, authSecret);

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: 'rider' }
    });
    if (createErr || !created.user) {
      return jsonResponse({ error: createErr?.message ?? 'Failed to create rider user.' }, 500);
    }

    const { data: riderProfile, error: profErr } = await admin
      .from('profiles')
      .insert({
        id: created.user.id,
        role: 'rider',
        phone,
        name
      })
      .select('*')
      .single();

    if (profErr) return jsonResponse({ error: profErr.message }, 500);

    let route = null;
    if (routeName) {
      const { data: routeRow } = await admin
        .from('routes')
        .upsert({ name: routeName, rider_id: riderProfile.id, is_active: true }, { onConflict: 'name' })
        .select('*')
        .single();
      route = routeRow ?? null;
    }

    return jsonResponse({ rider: riderProfile, route }, 200);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Unexpected error' }, 400);
  }
});
