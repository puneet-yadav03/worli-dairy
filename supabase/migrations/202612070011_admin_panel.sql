-- 0011: Admin panel RPCs (products, customers, manual wallet adjust, routes, live status, settings, demo reset)

CREATE OR REPLACE FUNCTION public.admin_list_products()
RETURNS SETOF public.products
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM public.products
  WHERE public.is_admin()
  ORDER BY category ASC, name ASC, price_paise ASC;
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_product(
  p_id uuid DEFAULT NULL,
  p_name text DEFAULT '',
  p_category text DEFAULT 'milk',
  p_unit_label text DEFAULT '',
  p_price_paise bigint DEFAULT 0,
  p_is_active boolean DEFAULT true
)
RETURNS public.products
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.products;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin role required'; END IF;
  IF length(trim(p_name)) < 2 THEN RAISE EXCEPTION 'Product name required'; END IF;
  IF p_category NOT IN ('milk', 'dairy') THEN RAISE EXCEPTION 'Invalid category'; END IF;
  IF length(trim(p_unit_label)) < 1 THEN RAISE EXCEPTION 'Unit label required'; END IF;
  IF p_price_paise <= 0 THEN RAISE EXCEPTION 'Price must be positive paise'; END IF;

  IF p_id IS NULL THEN
    INSERT INTO public.products (name, category, unit_label, price_paise, is_active)
    VALUES (trim(p_name), p_category, trim(p_unit_label), p_price_paise, p_is_active)
    RETURNING * INTO v_row;
  ELSE
    UPDATE public.products
    SET name = trim(p_name),
        category = p_category,
        unit_label = trim(p_unit_label),
        price_paise = p_price_paise,
        is_active = p_is_active
    WHERE id = p_id
    RETURNING * INTO v_row;
  END IF;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_toggle_product(p_id uuid, p_is_active boolean)
RETURNS public.products
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.products;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin role required'; END IF;
  UPDATE public.products SET is_active = p_is_active WHERE id = p_id RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_customers()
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
    'id', p.id,
    'name', p.name,
    'phone', p.phone,
    'address_line', p.address_line,
    'route_id', p.route_id,
    'route_name', r.name,
    'route_seq', p.route_seq,
    'balance_paise', COALESCE(w.balance_paise, 0),
    'current_streak', COALESCE(st.current_streak, 0),
    'subscriptions', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', s.id,
        'product_name', pr.name,
        'unit_label', pr.unit_label,
        'quantity', s.quantity,
        'frequency', s.frequency
      )), '[]'::jsonb)
      FROM public.subscriptions s
      JOIN public.products pr ON pr.id = s.product_id
      WHERE s.customer_id = p.id AND s.status = 'active'
    )
  ) ORDER BY p.phone ASC), '[]'::jsonb)
  INTO v_res
  FROM public.profiles p
  LEFT JOIN public.routes r ON r.id = p.route_id
  LEFT JOIN public.wallet_accounts w ON w.customer_id = p.id
  LEFT JOIN public.streaks st ON st.customer_id = p.id
  WHERE p.role = 'consumer';

  RETURN v_res;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_wallet_adjust(
  p_customer_id uuid,
  p_amount_paise bigint,
  p_reason text
)
RETURNS public.wallet_transactions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_reason text := trim(COALESCE(p_reason, ''));
  v_type text;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin role required'; END IF;
  IF p_amount_paise IS NULL OR p_amount_paise = 0 THEN
    RAISE EXCEPTION 'Adjustment amount must be non-zero';
  END IF;
  IF length(v_reason) < 5 THEN
    RAISE EXCEPTION 'Reason must be at least 5 characters';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_customer_id AND role = 'consumer') THEN
    RAISE EXCEPTION 'Consumer not found';
  END IF;

  v_type := CASE WHEN p_amount_paise > 0 THEN 'manual_credit' ELSE 'manual_debit' END;

  RETURN public.wallet_apply(
    p_customer_id,
    v_type,
    p_amount_paise,
    'manual:' || gen_random_uuid()::text,
    'admin_adjust',
    NULL,
    v_reason,
    v_uid
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_riders_and_routes()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_riders jsonb;
  v_routes jsonb;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin role required'; END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'phone', p.phone,
    'created_at', p.created_at
  ) ORDER BY p.phone), '[]'::jsonb)
  INTO v_riders
  FROM public.profiles p
  WHERE p.role = 'rider';

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'name', r.name,
    'rider_id', r.rider_id,
    'rider_name', rp.name,
    'is_active', r.is_active,
    'customer_count', (SELECT COUNT(*)::integer FROM public.profiles c WHERE c.route_id = r.id)
  ) ORDER BY r.name), '[]'::jsonb)
  INTO v_routes
  FROM public.routes r
  LEFT JOIN public.profiles rp ON rp.id = r.rider_id;

  RETURN jsonb_build_object('riders', v_riders, 'routes', v_routes);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_route(
  p_id uuid DEFAULT NULL,
  p_name text DEFAULT '',
  p_rider_id uuid DEFAULT NULL,
  p_is_active boolean DEFAULT true
)
RETURNS public.routes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.routes;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin role required'; END IF;
  IF length(trim(p_name)) < 2 THEN RAISE EXCEPTION 'Route name required'; END IF;

  IF p_id IS NULL THEN
    INSERT INTO public.routes (name, rider_id, is_active)
    VALUES (trim(p_name), p_rider_id, p_is_active)
    RETURNING * INTO v_row;
  ELSE
    UPDATE public.routes
    SET name = trim(p_name),
        rider_id = p_rider_id,
        is_active = p_is_active
    WHERE id = p_id
    RETURNING * INTO v_row;
  END IF;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_assign_route(
  p_customer_id uuid,
  p_route_id uuid,
  p_route_seq integer
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prof public.profiles;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin role required'; END IF;
  IF p_route_seq IS NOT NULL AND p_route_seq < 1 THEN
    RAISE EXCEPTION 'Sequence must be >= 1';
  END IF;

  UPDATE public.profiles
  SET route_id = p_route_id,
      route_seq = p_route_seq
  WHERE id = p_customer_id AND role = 'consumer'
  RETURNING * INTO v_prof;

  IF NOT FOUND THEN RAISE EXCEPTION 'Consumer not found'; END IF;
  RETURN v_prof;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_today_status(p_date date DEFAULT public.ist_today())
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total integer := 0;
  v_delivered integer := 0;
  v_pending integer := 0;
  v_not_delivered integer := 0;
  v_routes jsonb;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin role required'; END IF;

  IF p_date <= public.ist_today() THEN
    PERFORM public.lock_day(p_date, false);
    PERFORM public.enforce_lockout(p_date);
  END IF;

  SELECT
    COUNT(*)::integer,
    COUNT(*) FILTER (WHERE status = 'delivered')::integer,
    COUNT(*) FILTER (WHERE status = 'scheduled')::integer,
    COUNT(*) FILTER (WHERE status = 'not_delivered')::integer
  INTO v_total, v_delivered, v_pending, v_not_delivered
  FROM public.orders
  WHERE delivery_date = p_date;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'route_id', r.id,
    'route_name', r.name,
    'rider_name', COALESCE(rp.name, 'Unassigned'),
    'total', COUNT(o.id)::integer,
    'delivered', COUNT(o.id) FILTER (WHERE o.status = 'delivered')::integer,
    'pending', COUNT(o.id) FILTER (WHERE o.status = 'scheduled')::integer,
    'not_delivered', COUNT(o.id) FILTER (WHERE o.status = 'not_delivered')::integer,
    'completion_rate', CASE
      WHEN COUNT(o.id) = 0 THEN 0
      ELSE ROUND((COUNT(o.id) FILTER (WHERE o.status = 'delivered'))::numeric / COUNT(o.id), 4)
    END
  ) ORDER BY r.name), '[]'::jsonb)
  INTO v_routes
  FROM public.routes r
  LEFT JOIN public.profiles rp ON rp.id = r.rider_id
  LEFT JOIN public.orders o ON o.route_id = r.id AND o.delivery_date = p_date
  GROUP BY r.id, r.name, rp.name;

  RETURN jsonb_build_object(
    'delivery_date', p_date,
    'lockout_time', public.get_setting_text('rider_lockout_time', '07:00'),
    'cutoff_time', public.get_setting_text('order_cutoff_time', '20:00'),
    'total_orders', v_total,
    'delivered', v_delivered,
    'pending', v_pending,
    'not_delivered', v_not_delivered,
    'completion_rate', CASE WHEN v_total = 0 THEN 0 ELSE ROUND(v_delivered::numeric / v_total, 4) END,
    'routes', v_routes
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_get_settings()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin role required'; END IF;
  RETURN jsonb_build_object(
    'order_cutoff_time', public.get_setting_text('order_cutoff_time', '20:00'),
    'rider_lockout_time', public.get_setting_text('rider_lockout_time', '07:00'),
    'sync_grace_minutes', public.get_setting_int('sync_grace_minutes', 180),
    'anchor_max_age_minutes', public.get_setting_int('anchor_max_age_minutes', 360),
    'low_balance_days', public.get_setting_int('low_balance_days', 2),
    'milestones', public.get_setting_json('milestones')
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_settings(
  p_order_cutoff_time text,
  p_rider_lockout_time text,
  p_sync_grace_minutes integer,
  p_anchor_max_age_minutes integer,
  p_low_balance_days integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin role required'; END IF;

  IF p_order_cutoff_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    RAISE EXCEPTION 'Cutoff time must be HH:MM (24h)';
  END IF;
  IF p_rider_lockout_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    RAISE EXCEPTION 'Lockout time must be HH:MM (24h)';
  END IF;
  IF p_sync_grace_minutes < 0 OR p_sync_grace_minutes > 720 THEN
    RAISE EXCEPTION 'Sync grace must be 0..720 minutes';
  END IF;
  IF p_anchor_max_age_minutes < 10 OR p_anchor_max_age_minutes > 1440 THEN
    RAISE EXCEPTION 'Anchor max age must be 10..1440 minutes';
  END IF;
  IF p_low_balance_days < 1 OR p_low_balance_days > 14 THEN
    RAISE EXCEPTION 'Low balance days must be 1..14';
  END IF;

  INSERT INTO public.app_settings (key, value)
  VALUES
    ('order_cutoff_time', to_jsonb(p_order_cutoff_time)),
    ('rider_lockout_time', to_jsonb(p_rider_lockout_time)),
    ('sync_grace_minutes', to_jsonb(p_sync_grace_minutes)),
    ('anchor_max_age_minutes', to_jsonb(p_anchor_max_age_minutes)),
    ('low_balance_days', to_jsonb(p_low_balance_days))
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

  RETURN public.admin_get_settings();
END;
$$;

CREATE OR REPLACE FUNCTION public.demo_reset_today()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := public.ist_today();
  v_order_ids uuid[];
  v_tx record;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin role required'; END IF;

  SELECT COALESCE(array_agg(id), '{}') INTO v_order_ids
  FROM public.orders
  WHERE delivery_date = v_today;

  IF array_length(v_order_ids, 1) > 0 THEN
    DELETE FROM public.rider_actions WHERE order_id = ANY(v_order_ids);
    DELETE FROM public.offer_redemptions WHERE ref_type = 'order' AND ref_id = ANY(v_order_ids);

    FOR v_tx IN
      SELECT customer_id, SUM(amount_paise)::bigint AS net_amt
      FROM public.wallet_transactions
      WHERE ref_type = 'order' AND ref_id = ANY(v_order_ids)
      GROUP BY customer_id
    LOOP
      UPDATE public.wallet_accounts
      SET balance_paise = balance_paise - v_tx.net_amt
      WHERE customer_id = v_tx.customer_id;
    END LOOP;

    DELETE FROM public.wallet_transactions
    WHERE ref_type = 'order' AND ref_id = ANY(v_order_ids);
  END IF;

  DELETE FROM public.day_locks WHERE delivery_date = v_today;
  DELETE FROM public.orders WHERE delivery_date = v_today;

  PERFORM public.lock_day(v_today, true);

  RETURN jsonb_build_object(
    'reset_date', v_today,
    'orders_created', (SELECT COUNT(*)::integer FROM public.orders WHERE delivery_date = v_today)
  );
END;
$$;
