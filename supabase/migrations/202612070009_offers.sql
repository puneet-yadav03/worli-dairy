-- 0009: Offers previews, listing, and admin CRUD / stats

CREATE OR REPLACE FUNCTION public.preview_recharge(p_amount_paise bigint)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_offer public.offers;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  SELECT o.* INTO v_offer
  FROM public.offers o
  WHERE o.type = 'recharge_bonus'
    AND o.is_active = true
    AND now() BETWEEN o.starts_at AND o.ends_at
    AND (o.config->>'min_recharge_paise')::bigint <= p_amount_paise
    AND (
      SELECT COUNT(*)
      FROM public.offer_redemptions r
      WHERE r.offer_id = o.id AND r.customer_id = v_uid AND r.ref_type = 'recharge'
    ) < o.usage_limit_per_customer
  ORDER BY (o.config->>'bonus_paise')::bigint DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('bonus_paise', 0, 'offer_id', NULL, 'offer_name', NULL);
  END IF;

  RETURN jsonb_build_object(
    'bonus_paise', COALESCE((v_offer.config->>'bonus_paise')::bigint, 0),
    'offer_id', v_offer.id,
    'offer_name', v_offer.name
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.preview_subscription_offer(p_product_id uuid, p_quantity integer DEFAULT 1)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_prof public.profiles;
  v_prod public.products;
  v_offer public.offers;
  v_intro_price bigint;
  v_max_units integer;
  v_days integer;
  v_eligible boolean := false;
  v_savings bigint := 0;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  SELECT * INTO v_prod FROM public.products WHERE id = p_product_id AND is_active = true;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('eligible', false);
  END IF;

  SELECT * INTO v_offer
  FROM public.offers o
  WHERE o.type = 'intro_price'
    AND o.is_active = true
    AND now() BETWEEN o.starts_at AND o.ends_at
  ORDER BY o.created_at DESC
  LIMIT 1;

  IF NOT FOUND OR v_prod.category <> COALESCE(v_offer.config->>'category', 'milk') THEN
    RETURN jsonb_build_object('eligible', false);
  END IF;

  v_intro_price := COALESCE((v_offer.config->>'unit_price_paise')::bigint, 100);
  v_max_units := COALESCE((v_offer.config->>'max_units_per_day')::integer, 2);
  v_days := COALESCE((v_offer.config->>'days')::integer, 7);

  v_eligible := NOT EXISTS (
    SELECT 1 FROM public.orders o WHERE o.customer_id = v_uid AND o.status = 'delivered'
  ) AND NOT EXISTS (
    SELECT 1
    FROM public.offer_redemptions r
    JOIN public.profiles op ON op.id = r.customer_id
    WHERE r.offer_id = v_offer.id
      AND r.ref_type = 'enrollment'
      AND (
        op.phone = v_prof.phone
        OR (v_prof.address_key IS NOT NULL AND op.address_key = v_prof.address_key)
        OR (v_prof.device_id IS NOT NULL AND op.device_id = v_prof.device_id)
      )
  );

  IF v_eligible THEN
    v_savings := LEAST(GREATEST(p_quantity, 1), v_max_units) * GREATEST(0, v_prod.price_paise - v_intro_price);
  END IF;

  RETURN jsonb_build_object(
    'eligible', v_eligible,
    'offer_id', v_offer.id,
    'offer_name', v_offer.name,
    'intro_unit_price_paise', v_intro_price,
    'days', v_days,
    'max_units_per_day', v_max_units,
    'estimated_daily_savings_paise', v_savings
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.list_active_offers()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_offers jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', o.id,
    'name', o.name,
    'type', o.type,
    'config', o.config,
    'eligibility', o.eligibility,
    'starts_at', o.starts_at,
    'ends_at', o.ends_at,
    'usage_limit_per_customer', o.usage_limit_per_customer,
    'enrolled', EXISTS (
      SELECT 1 FROM public.offer_redemptions r
      WHERE r.offer_id = o.id AND r.customer_id = v_uid AND r.ref_type = 'enrollment'
    ),
    'redemptions_used', (
      SELECT COUNT(*)::integer FROM public.offer_redemptions r
      WHERE r.offer_id = o.id AND r.customer_id = v_uid
        AND r.ref_type = CASE WHEN o.type = 'intro_price' THEN 'order' ELSE 'recharge' END
    )
  ) ORDER BY o.created_at DESC), '[]'::jsonb)
  INTO v_offers
  FROM public.offers o
  WHERE o.is_active = true
    AND now() BETWEEN o.starts_at AND o.ends_at;

  RETURN v_offers;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_offer(
  p_id uuid DEFAULT NULL,
  p_name text DEFAULT '',
  p_type text DEFAULT 'recharge_bonus',
  p_config jsonb DEFAULT '{}'::jsonb,
  p_eligibility jsonb DEFAULT '{}'::jsonb,
  p_starts_at timestamptz DEFAULT now(),
  p_ends_at timestamptz DEFAULT (now() + interval '90 days'),
  p_is_active boolean DEFAULT true,
  p_usage_limit integer DEFAULT 1
)
RETURNS public.offers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.offers;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin role required'; END IF;
  IF length(trim(p_name)) < 2 THEN RAISE EXCEPTION 'Offer name required'; END IF;
  IF p_type NOT IN ('intro_price', 'recharge_bonus') THEN RAISE EXCEPTION 'Invalid offer type'; END IF;

  IF p_id IS NULL THEN
    INSERT INTO public.offers (name, type, config, eligibility, starts_at, ends_at, is_active, usage_limit_per_customer)
    VALUES (trim(p_name), p_type, p_config, p_eligibility, p_starts_at, p_ends_at, p_is_active, GREATEST(1, p_usage_limit))
    RETURNING * INTO v_row;
  ELSE
    UPDATE public.offers
    SET name = trim(p_name),
        type = p_type,
        config = p_config,
        eligibility = p_eligibility,
        starts_at = p_starts_at,
        ends_at = p_ends_at,
        is_active = p_is_active,
        usage_limit_per_customer = GREATEST(1, p_usage_limit)
    WHERE id = p_id
    RETURNING * INTO v_row;
  END IF;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_toggle_offer(p_offer_id uuid, p_is_active boolean)
RETURNS public.offers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.offers;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin role required'; END IF;
  UPDATE public.offers SET is_active = p_is_active WHERE id = p_offer_id RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_offer_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_res jsonb;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin role required'; END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', o.id,
    'name', o.name,
    'type', o.type,
    'config', o.config,
    'starts_at', o.starts_at,
    'ends_at', o.ends_at,
    'is_active', o.is_active,
    'usage_limit_per_customer', o.usage_limit_per_customer,
    'redemptions_count', (
      SELECT COUNT(*)::integer FROM public.offer_redemptions r
      WHERE r.offer_id = o.id
        AND r.ref_type IN ('order', 'recharge')
    ),
    'distinct_customers', (
      SELECT COUNT(DISTINCT r.customer_id)::integer FROM public.offer_redemptions r
      WHERE r.offer_id = o.id
    ),
    'total_discount_paise', (
      SELECT COALESCE(SUM(r.discount_paise), 0)::bigint FROM public.offer_redemptions r
      WHERE r.offer_id = o.id
    )
  ) ORDER BY o.created_at DESC), '[]'::jsonb)
  INTO v_res
  FROM public.offers o;

  RETURN v_res;
END;
$$;
