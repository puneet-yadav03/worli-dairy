-- 0006: Authoritative wallet_apply helper, credit_recharge, and get_wallet_summary

CREATE OR REPLACE FUNCTION public.wallet_apply(
  p_customer_id uuid,
  p_type text,
  p_amount_paise bigint,
  p_idempotency_key text,
  p_ref_type text DEFAULT NULL,
  p_ref_id uuid DEFAULT NULL,
  p_reason text DEFAULT '',
  p_created_by uuid DEFAULT NULL
)
RETURNS public.wallet_transactions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance bigint;
  v_new_balance bigint;
  v_tx public.wallet_transactions;
BEGIN
  INSERT INTO public.wallet_accounts (customer_id, balance_paise)
  VALUES (p_customer_id, 0)
  ON CONFLICT (customer_id) DO NOTHING;

  SELECT balance_paise INTO v_balance
  FROM public.wallet_accounts
  WHERE customer_id = p_customer_id
  FOR UPDATE;

  SELECT * INTO v_tx
  FROM public.wallet_transactions
  WHERE idempotency_key = p_idempotency_key;

  IF FOUND THEN
    RETURN v_tx;
  END IF;

  v_new_balance := v_balance + p_amount_paise;

  INSERT INTO public.wallet_transactions (
    customer_id,
    type,
    amount_paise,
    balance_after_paise,
    ref_type,
    ref_id,
    reason,
    idempotency_key,
    created_by
  )
  VALUES (
    p_customer_id,
    p_type,
    p_amount_paise,
    v_new_balance,
    p_ref_type,
    p_ref_id,
    COALESCE(p_reason, ''),
    p_idempotency_key,
    p_created_by
  )
  ON CONFLICT (idempotency_key) DO NOTHING
  RETURNING * INTO v_tx;

  IF NOT FOUND THEN
    SELECT * INTO v_tx
    FROM public.wallet_transactions
    WHERE idempotency_key = p_idempotency_key;
    RETURN v_tx;
  END IF;

  UPDATE public.wallet_accounts
  SET balance_paise = v_new_balance
  WHERE customer_id = p_customer_id;

  RETURN v_tx;
END;
$$;

REVOKE ALL ON FUNCTION public.wallet_apply(uuid, text, bigint, text, text, uuid, text, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.credit_recharge(
  p_razorpay_order_id text,
  p_razorpay_payment_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rp public.recharge_payments;
  v_offer public.offers;
  v_bonus bigint := 0;
  v_offer_id uuid := NULL;
  v_tx public.wallet_transactions;
  v_bal bigint;
BEGIN
  SELECT * INTO v_rp
  FROM public.recharge_payments
  WHERE razorpay_order_id = p_razorpay_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recharge order % not found', p_razorpay_order_id;
  END IF;

  IF v_rp.status = 'paid' THEN
    SELECT balance_paise INTO v_bal
    FROM public.wallet_accounts
    WHERE customer_id = v_rp.customer_id;
    RETURN jsonb_build_object(
      'already_paid', true,
      'amount_paise', v_rp.amount_paise,
      'bonus_paise', v_rp.bonus_paise,
      'balance_paise', COALESCE(v_bal, 0)
    );
  END IF;

  UPDATE public.recharge_payments
  SET status = 'paid',
      razorpay_payment_id = p_razorpay_payment_id,
      paid_at = now()
  WHERE id = v_rp.id;

  v_tx := public.wallet_apply(
    v_rp.customer_id,
    'recharge',
    v_rp.amount_paise,
    'recharge:' || p_razorpay_payment_id,
    'recharge',
    v_rp.id,
    'Wallet recharge via Razorpay',
    v_rp.customer_id
  );

  -- Evaluate recharge_bonus offer server-side under lock
  SELECT o.* INTO v_offer
  FROM public.offers o
  WHERE o.type = 'recharge_bonus'
    AND o.is_active = true
    AND now() BETWEEN o.starts_at AND o.ends_at
    AND (o.config->>'min_recharge_paise')::bigint <= v_rp.amount_paise
    AND (
      SELECT COUNT(*)
      FROM public.offer_redemptions r
      WHERE r.offer_id = o.id AND r.customer_id = v_rp.customer_id AND r.ref_type = 'recharge'
    ) < o.usage_limit_per_customer
  ORDER BY (o.config->>'bonus_paise')::bigint DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    v_bonus := COALESCE((v_offer.config->>'bonus_paise')::bigint, 0);
    IF v_bonus > 0 THEN
      INSERT INTO public.offer_redemptions (offer_id, customer_id, ref_type, ref_id, discount_paise)
      VALUES (v_offer.id, v_rp.customer_id, 'recharge', v_rp.id, v_bonus)
      ON CONFLICT (offer_id, ref_type, ref_id) DO NOTHING;

      IF FOUND THEN
        v_offer_id := v_offer.id;
        UPDATE public.recharge_payments
        SET bonus_paise = v_bonus, offer_id = v_offer_id
        WHERE id = v_rp.id;

        v_tx := public.wallet_apply(
          v_rp.customer_id,
          'recharge_bonus',
          v_bonus,
          'bonus:' || p_razorpay_payment_id,
          'recharge',
          v_rp.id,
          v_offer.name,
          v_rp.customer_id
        );
      ELSE
        v_bonus := 0;
      END IF;
    END IF;
  END IF;

  SELECT balance_paise INTO v_bal
  FROM public.wallet_accounts
  WHERE customer_id = v_rp.customer_id;

  RETURN jsonb_build_object(
    'already_paid', false,
    'amount_paise', v_rp.amount_paise,
    'bonus_paise', v_bonus,
    'offer_id', v_offer_id,
    'balance_paise', COALESCE(v_bal, v_tx.balance_after_paise)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.credit_recharge(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_recharge(text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_wallet_summary()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_balance bigint := 0;
  v_rem bigint;
  v_days_covered integer := 0;
  v_low_days integer := public.get_setting_int('low_balance_days', 2);
  v_has_active_sub boolean := false;
  v_today date := public.ist_today();
  v_d date;
  v_day_cost bigint;
  v_txs jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  SELECT COALESCE(balance_paise, 0) INTO v_balance
  FROM public.wallet_accounts
  WHERE customer_id = v_uid;

  SELECT EXISTS (
    SELECT 1 FROM public.subscriptions WHERE customer_id = v_uid AND status = 'active'
  ) INTO v_has_active_sub;

  IF NOT v_has_active_sub THEN
    v_days_covered := 99;
  ELSE
    v_rem := v_balance;
    FOR i IN 1..30 LOOP
      v_d := v_today + i;
      SELECT COALESCE(SUM(eo.unit_price_paise * eo.quantity), 0)::bigint
      INTO v_day_cost
      FROM public.effective_orders(v_d) eo
      WHERE eo.customer_id = v_uid;

      IF v_day_cost > 0 THEN
        IF v_rem >= v_day_cost THEN
          v_rem := v_rem - v_day_cost;
          v_days_covered := v_days_covered + 1;
        ELSE
          EXIT;
        END IF;
      END IF;
    END LOOP;
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', wt.id,
    'type', wt.type,
    'amount_paise', wt.amount_paise,
    'balance_after_paise', wt.balance_after_paise,
    'reason', wt.reason,
    'created_at', wt.created_at
  ) ORDER BY wt.created_at DESC), '[]'::jsonb)
  INTO v_txs
  FROM (
    SELECT * FROM public.wallet_transactions
    WHERE customer_id = v_uid
    ORDER BY created_at DESC
    LIMIT 50
  ) wt;

  RETURN jsonb_build_object(
    'balance_paise', v_balance,
    'days_covered', v_days_covered,
    'low_balance_days', v_low_days,
    'low_balance', (v_has_active_sub AND v_days_covered < v_low_days),
    'transactions', v_txs
  );
END;
$$;
