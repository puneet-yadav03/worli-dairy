import { jsonResponse } from '../_shared/cors.ts';
import { hmacSha256Hex, timingSafeEqualHex } from '../_shared/crypto.ts';
import { getAdminClient } from '../_shared/supabaseAdmin.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const rawBody = await req.text();
    const signature = req.headers.get('X-Razorpay-Signature') ?? '';
    const webhookSecret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET');

    if (!webhookSecret || !signature) {
      return jsonResponse({ error: 'Missing webhook signature or secret.' }, 400);
    }

    const expected = await hmacSha256Hex(rawBody, webhookSecret);
    if (!timingSafeEqualHex(expected, signature)) {
      return jsonResponse({ error: 'Invalid webhook signature.' }, 400);
    }

    const payload = JSON.parse(rawBody);
    const event = String(payload?.event ?? '');

    if (event === 'payment.captured' || event === 'order.paid') {
      const paymentEntity = payload?.payload?.payment?.entity;
      const orderEntity = payload?.payload?.order?.entity;
      const orderId = String(paymentEntity?.order_id ?? orderEntity?.id ?? '').trim();
      const paymentId = String(paymentEntity?.id ?? '').trim();

      if (orderId && paymentId) {
        const admin = getAdminClient();
        const { data, error } = await admin.rpc('credit_recharge', {
          p_razorpay_order_id: orderId,
          p_razorpay_payment_id: paymentId
        });
        if (error) {
          return jsonResponse({ error: error.message }, 500);
        }
        return jsonResponse({ ok: true, result: data }, 200);
      }
    }

    return jsonResponse({ ok: true, ignored: event }, 200);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Unexpected error' }, 400);
  }
});
