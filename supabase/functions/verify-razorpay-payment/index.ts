import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { hmacSha256Hex, timingSafeEqualHex } from '../_shared/crypto.ts';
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

    const body = await req.json();
    const razorpayOrderId = String(body?.razorpay_order_id ?? '').trim();
    const razorpayPaymentId = String(body?.razorpay_payment_id ?? '').trim();
    const razorpaySignature = String(body?.razorpay_signature ?? '').trim();

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return jsonResponse({ error: 'Missing payment verification fields.' }, 400);
    }

    const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
    if (!keySecret) return jsonResponse({ error: 'Razorpay secret not configured.' }, 500);

    const expected = await hmacSha256Hex(`${razorpayOrderId}|${razorpayPaymentId}`, keySecret);
    if (!timingSafeEqualHex(expected, razorpaySignature)) {
      return jsonResponse({ error: 'Invalid payment signature.' }, 400);
    }

    const { data: paymentRow } = await admin
      .from('recharge_payments')
      .select('customer_id')
      .eq('razorpay_order_id', razorpayOrderId)
      .maybeSingle();

    if (!paymentRow || paymentRow.customer_id !== userRes.user.id) {
      return jsonResponse({ error: 'Order not found for user.' }, 404);
    }

    const { data, error: rpcErr } = await admin.rpc('credit_recharge', {
      p_razorpay_order_id: razorpayOrderId,
      p_razorpay_payment_id: razorpayPaymentId
    });

    if (rpcErr) return jsonResponse({ error: rpcErr.message }, 500);

    return jsonResponse(data);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Unexpected error' }, 400);
  }
});
