import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { hmacSha256Hex, normalizeIndianPhone } from '../_shared/crypto.ts';
import { getAdminClient, getAnonClient } from '../_shared/supabaseAdmin.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const phone = normalizeIndianPhone(String(body?.phone ?? ''));
    const otp = String(body?.otp ?? '').trim();
    const deviceId = typeof body?.device_id === 'string' && body.device_id.trim() ? body.device_id.trim() : null;

    if (!phone) {
      return jsonResponse({ error: 'Enter a valid 10-digit Indian phone number (+91XXXXXXXXXX).' }, 400);
    }

    const expectedOtp = Deno.env.get('MOCK_OTP') ?? '123456';
    if (otp !== expectedOtp) {
      return jsonResponse({ error: 'Invalid OTP.' }, 401);
    }

    const authSecret = Deno.env.get('AUTH_SECRET');
    if (!authSecret) {
      return jsonResponse({ error: 'Server auth secret is not configured.' }, 500);
    }

    const email = `${phone.replace('+', '')}@worli.test`;
    const password = await hmacSha256Hex(phone, authSecret);

    const admin = getAdminClient();
    const { data: existingProfile, error: profErr } = await admin
      .from('profiles')
      .select('*')
      .eq('phone', phone)
      .maybeSingle();

    if (profErr) {
      return jsonResponse({ error: profErr.message }, 500);
    }

    let profile = existingProfile;

    if (!profile) {
      const { data: createdAuth, error: createAuthErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { role: 'consumer' }
      });

      if (createAuthErr || !createdAuth.user) {
        return jsonResponse({ error: createAuthErr?.message ?? 'Failed to create auth user.' }, 500);
      }

      const newId = createdAuth.user.id;
      const { data: insertedProfile, error: insertProfErr } = await admin
        .from('profiles')
        .insert({
          id: newId,
          role: 'consumer',
          phone,
          name: `Customer ${phone.slice(-4)}`,
          device_id: deviceId
        })
        .select('*')
        .single();

      if (insertProfErr) {
        return jsonResponse({ error: insertProfErr.message }, 500);
      }

      await admin.from('wallet_accounts').upsert({ customer_id: newId, balance_paise: 0 }, { onConflict: 'customer_id' });
      await admin.from('streaks').upsert({ customer_id: newId, current_streak: 0, longest_streak: 0 }, { onConflict: 'customer_id' });
      profile = insertedProfile;
    } else {
      await admin.auth.admin.updateUserById(profile.id, {
        email,
        password,
        email_confirm: true,
        app_metadata: { role: profile.role }
      });
      if (deviceId && profile.device_id !== deviceId) {
        const { data: updatedProf } = await admin
          .from('profiles')
          .update({ device_id: deviceId })
          .eq('id', profile.id)
          .select('*')
          .single();
        if (updatedProf) profile = updatedProf;
      }
    }

    const anon = getAnonClient();
    const { data: signInData, error: signInErr } = await anon.auth.signInWithPassword({
      email,
      password
    });

    if (signInErr || !signInData.session) {
      return jsonResponse({ error: signInErr?.message ?? 'Unable to create session.' }, 500);
    }

    return jsonResponse({
      session: {
        access_token: signInData.session.access_token,
        refresh_token: signInData.session.refresh_token
      },
      profile
    });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Unexpected error' }, 400);
  }
});
