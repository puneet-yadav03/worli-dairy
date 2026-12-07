import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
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
    const { data: userRes, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userRes.user) return jsonResponse({ error: 'Unauthorized' }, 401);

    const { data: prof } = await admin
      .from('profiles')
      .select('role')
      .eq('id', userRes.user.id)
      .single();

    if (prof?.role !== 'consumer') {
      return jsonResponse({ error: 'Only consumers can recharge wallet.' }, 403);
    }

    const body = await req.json();
    const amountPaise = Number(body?.amount_paise);
    if (!Number.isInteger(amountPaise) || amountPaise < 10_000 || amountPaise > 1_000_000) {
      return jsonResponse({ error: 'Amount must be between ₹100 and ₹10,000.' }, 400);
    }

    const keyId = Deno.env.get('RAZORPAY_KEY_ID');
    const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
    if (!keyId || !keySecret) {
      return jsonResponse({ error: 'Razorpay credentials not configured.' }, 500);
    }

    const basicAuth = btoa(`${keyId}:${keySecret}`);
    const receipt = `wd_${userRes.user.id.slice(0, 8)}_${Date.now()}`;
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt
      })
    });

    const rzpJson = await rzpRes.json();
    if (!rzpRes.ok || !rzpJson?.id) {
      return jsonResponse({ error: rzpJson?.error?.description ?? 'Razorpay order creation failed.' }, 502);
    }

    const { error: insertErr } = await admin.from('recharge_payments').insert({
      customer_id: userRes.user.id,
      amount_paise: amountPaise,
      razorpay_order_id: rzpJson.id,
      status: 'created'
    });

    if (insertErr) {
      return jsonResponse({ error: insertErr.message }, 500);
    }

    return jsonResponse({
      razorpay_order_id: rzpJson.id,
      amount_paise: amountPaise,
      key_id: keyId
    });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Unexpected error' }, 400);
  }
});
