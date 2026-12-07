-- 0005: Consumer catalogue, subscriptions, exceptions (skip/pause/addon), profile instructions, and calendar

CREATE OR REPLACE FUNCTION public.list_catalogue()
RETURNS SETOF public.products
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT *
  FROM public.products
  WHERE is_active = true
  ORDER BY category ASC, name ASC, price_paise ASC;
$$;

CREATE OR REPLACE FUNCTION public.get_my_subscriptions()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_subs jsonb;
  v_exceptions jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', s.id,
    'product_id', s.product_id,
    'product_name', p.name,
    'category', p.category,
    'unit_label', p.unit_label,
    'price_paise', p.price_paise,
    'quantity', s.quantity,
    'frequency', s.frequency,
    'weekdays', s.weekdays,
    'start_date', s.start_date,
    'next_quantity', s.next_quantity,
    'next_quantity_from', s.next_quantity_from,
    'status', s.status
  ) ORDER BY s.created_at DESC), '[]'::jsonb)
  INTO v_subs
  FROM public.subscriptions s
  JOIN public.products p ON p.id = s.product_id
  WHERE s.customer_id = v_uid AND s.status = 'active';

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', se.id,
    'kind', se.kind,
    'date_from', se.date_from,
    'date_to', se.date_to,
    'product_id', se.product_id,
    'product_name', p.name,
    'unit_label', p.unit_label,
    'quantity', se.quantity,
    'created_at', se.created_at
  ) ORDER BY se.date_from ASC, se.created_at DESC), '[]'::jsonb)
  INTO v_exceptions
  FROM public.subscription_exceptions se
  LEFT JOIN public.products p ON p.id = se.product_id
  WHERE se.customer_id = v_uid AND se.date_to >= public.ist_today();

  RETURN jsonb_build_object(
    'subscriptions', v_subs,
    'exceptions', v_exceptions,
    'earliest_editable_date', public.earliest_editable_date(),
    'cutoff_time', public.get_setting_text('order_cutoff_time', '20:00')
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.create_subscription(
  p_product_id uuid,
  p_quantity integer,
  p_frequency text,
  p_weekdays smallint[] DEFAULT '{}',
  p_start_date date DEFAULT (public.ist_today() + 1)
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_earliest date := public.earliest_editable_date();
  v_applied date := GREATEST(COALESCE(p_start_date, v_earliest), v_earliest);
  v_was_clamped boolean := COALESCE(p_start_date, v_earliest) < v_earliest;
  v_sub_id uuid;
BEGIN
  IF v_uid IS NULL OR public.auth_role() <> 'consumer' THEN
    RAISE EXCEPTION 'Consumer role required';
  END IF;
  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be greater than 0';
  END IF;
  IF p_frequency NOT IN ('daily', 'alternate', 'weekdays') THEN
    RAISE EXCEPTION 'Invalid frequency';
  END IF;
  IF p_frequency = 'weekdays' AND COALESCE(array_length(p_weekdays, 1), 0) = 0 THEN
    RAISE EXCEPTION 'Select at least one weekday';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.products WHERE id = p_product_id AND is_active = true) THEN
    RAISE EXCEPTION 'Product not available';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.subscriptions
    WHERE customer_id = v_uid AND product_id = p_product_id AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'You already have an active subscription for this product';
  END IF;

  INSERT INTO public.subscriptions (
    customer_id, product_id, quantity, frequency, weekdays, start_date, status
  )
  VALUES (
    v_uid, p_product_id, p_quantity, p_frequency, COALESCE(p_weekdays, '{}'), v_applied, 'active'
  )
  RETURNING id INTO v_sub_id;

  RETURN jsonb_build_object(
    'subscription_id', v_sub_id,
    'applied_from', v_applied,
    'was_clamped', v_was_clamped,
    'cutoff_time', public.get_setting_text('order_cutoff_time', '20:00')
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.update_subscription_qty(
  p_subscription_id uuid,
  p_new_quantity integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_earliest date := public.earliest_editable_date();
  v_was_clamped boolean := v_earliest > (public.ist_today() + 1);
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF p_new_quantity IS NULL OR p_new_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be positive';
  END IF;

  UPDATE public.subscriptions
  SET next_quantity = p_new_quantity,
      next_quantity_from = v_earliest
  WHERE id = p_subscription_id
    AND customer_id = v_uid
    AND status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active subscription not found';
  END IF;

  RETURN jsonb_build_object(
    'applied_from', v_earliest,
    'was_clamped', v_was_clamped,
    'cutoff_time', public.get_setting_text('order_cutoff_time', '20:00')
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_subscription(p_subscription_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_earliest date := public.earliest_editable_date();
  v_was_clamped boolean := v_earliest > (public.ist_today() + 1);
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  UPDATE public.subscriptions
  SET status = 'cancelled'
  WHERE id = p_subscription_id
    AND customer_id = v_uid
    AND status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active subscription not found';
  END IF;

  RETURN jsonb_build_object(
    'applied_from', v_earliest,
    'was_clamped', v_was_clamped,
    'cutoff_time', public.get_setting_text('order_cutoff_time', '20:00')
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.skip_day(p_target_date date DEFAULT (public.ist_today() + 1))
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_earliest date := public.earliest_editable_date();
  v_applied date := GREATEST(COALESCE(p_target_date, v_earliest), v_earliest);
  v_was_clamped boolean := COALESCE(p_target_date, v_earliest) < v_earliest;
BEGIN
  IF v_uid IS NULL OR public.auth_role() <> 'consumer' THEN
    RAISE EXCEPTION 'Consumer role required';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.subscription_exceptions
    WHERE customer_id = v_uid
      AND kind = 'skip'
      AND v_applied BETWEEN date_from AND date_to
  ) THEN
    INSERT INTO public.subscription_exceptions (customer_id, kind, date_from, date_to)
    VALUES (v_uid, 'skip', v_applied, v_applied);
  END IF;

  RETURN jsonb_build_object(
    'applied_from', v_applied,
    'was_clamped', v_was_clamped,
    'cutoff_time', public.get_setting_text('order_cutoff_time', '20:00')
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.pause_range(p_date_from date, p_date_to date)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_earliest date := public.earliest_editable_date();
  v_applied date := GREATEST(p_date_from, v_earliest);
  v_was_clamped boolean := p_date_from < v_earliest;
BEGIN
  IF v_uid IS NULL OR public.auth_role() <> 'consumer' THEN
    RAISE EXCEPTION 'Consumer role required';
  END IF;
  IF p_date_to < v_applied THEN
    RAISE EXCEPTION 'Pause end date must be on or after %', v_applied;
  END IF;

  INSERT INTO public.subscription_exceptions (customer_id, kind, date_from, date_to)
  VALUES (v_uid, 'pause', v_applied, p_date_to);

  RETURN jsonb_build_object(
    'applied_from', v_applied,
    'date_to', p_date_to,
    'was_clamped', v_was_clamped,
    'cutoff_time', public.get_setting_text('order_cutoff_time', '20:00')
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.add_one_time_addon(
  p_product_id uuid,
  p_quantity integer,
  p_target_date date DEFAULT (public.ist_today() + 1)
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_earliest date := public.earliest_editable_date();
  v_applied date := GREATEST(COALESCE(p_target_date, v_earliest), v_earliest);
  v_was_clamped boolean := COALESCE(p_target_date, v_earliest) < v_earliest;
BEGIN
  IF v_uid IS NULL OR public.auth_role() <> 'consumer' THEN
    RAISE EXCEPTION 'Consumer role required';
  END IF;
  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be positive';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.products WHERE id = p_product_id AND is_active = true) THEN
    RAISE EXCEPTION 'Product not available';
  END IF;

  INSERT INTO public.subscription_exceptions (
    customer_id, kind, date_from, date_to, product_id, quantity
  )
  VALUES (v_uid, 'addon', v_applied, v_applied, p_product_id, p_quantity);

  RETURN jsonb_build_object(
    'applied_from', v_applied,
    'was_clamped', v_was_clamped,
    'cutoff_time', public.get_setting_text('order_cutoff_time', '20:00')
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.update_delivery_instructions(
  p_name text DEFAULT NULL,
  p_address_line text DEFAULT NULL,
  p_delivery_instructions text DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_norm text;
  v_prof public.profiles;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  IF p_address_line IS NOT NULL THEN
    v_norm := substr(encode(digest(regexp_replace(lower(p_address_line), '[^a-z0-9]', '', 'g'), 'sha256'), 'hex'), 1, 16);
  END IF;

  UPDATE public.profiles
  SET name = COALESCE(NULLIF(trim(p_name), ''), name),
      address_line = COALESCE(p_address_line, address_line),
      address_key = COALESCE(v_norm, address_key),
      delivery_instructions = COALESCE(p_delivery_instructions, delivery_instructions)
  WHERE id = v_uid
  RETURNING * INTO v_prof;

  RETURN v_prof;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_calendar(p_month text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_start date := to_date(p_month || '-01', 'YYYY-MM-DD');
  v_end date := (date_trunc('month', v_start::timestamp) + interval '1 month - 1 day')::date;
  v_today date := public.ist_today();
  v_d date;
  v_ord record;
  v_items jsonb;
  v_status text;
  v_days jsonb := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  v_d := v_start;
  WHILE v_d <= v_end LOOP
    SELECT o.id, o.status, o.failure_reason, o.gross_paise, o.discount_paise
    INTO v_ord
    FROM public.orders o
    WHERE o.customer_id = v_uid AND o.delivery_date = v_d;

    IF FOUND THEN
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'product_name', p.name,
        'unit_label', p.unit_label,
        'quantity', oi.quantity,
        'source', oi.source
      )), '[]'::jsonb)
      INTO v_items
      FROM public.order_items oi
      JOIN public.products p ON p.id = oi.product_id
      WHERE oi.order_id = v_ord.id;

      v_days := v_days || jsonb_build_array(jsonb_build_object(
        'date', v_d,
        'status', v_ord.status,
        'failure_reason', v_ord.failure_reason,
        'gross_paise', v_ord.gross_paise,
        'discount_paise', v_ord.discount_paise,
        'items', v_items
      ));
    ELSE
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'product_name', eo.product_name,
        'unit_label', eo.unit_label,
        'quantity', eo.quantity,
        'source', eo.source
      )), '[]'::jsonb)
      INTO v_items
      FROM public.effective_orders(v_d) eo
      WHERE eo.customer_id = v_uid;

      IF jsonb_array_length(v_items) > 0 AND v_d >= v_today THEN
        v_status := 'scheduled';
      ELSIF EXISTS (
        SELECT 1 FROM public.subscription_exceptions se
        WHERE se.customer_id = v_uid AND se.kind = 'pause' AND v_d BETWEEN se.date_from AND se.date_to
      ) THEN
        v_status := 'paused';
      ELSIF EXISTS (
        SELECT 1 FROM public.subscription_exceptions se
        WHERE se.customer_id = v_uid AND se.kind = 'skip' AND v_d BETWEEN se.date_from AND se.date_to
      ) THEN
        v_status := 'skipped';
      ELSE
        v_status := 'none';
      END IF;

      v_days := v_days || jsonb_build_array(jsonb_build_object(
        'date', v_d,
        'status', v_status,
        'failure_reason', NULL,
        'gross_paise', 0,
        'discount_paise', 0,
        'items', CASE WHEN v_status = 'scheduled' THEN v_items ELSE '[]'::jsonb END
      ));
    END IF;

    v_d := v_d + 1;
  END LOOP;

  RETURN jsonb_build_object('month', p_month, 'days', v_days);
END;
$$;
