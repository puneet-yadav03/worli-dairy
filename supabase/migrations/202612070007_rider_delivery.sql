-- 0007: Rider route, load summary, and authoritative delivery charging + intro_price offer

CREATE OR REPLACE FUNCTION public.haversine_meters(
  lat1 double precision,
  lng1 double precision,
  lat2 double precision,
  lng2 double precision
)
RETURNS double precision
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT 6371000.0 * 2.0 * asin(sqrt(
    power(sin(radians((lat2 - lat1) / 2.0)), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians((lng2 - lng1) / 2.0)), 2)
  ));
$$;

CREATE OR REPLACE FUNCTION public.apply_delivery_charge(p_order_id uuid)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_prof public.profiles;
  v_offer public.offers;
  v_enrolled boolean := false;
  v_days_used integer := 0;
  v_max_days integer := 7;
  v_max_units integer := 2;
  v_intro_price bigint := 100;
  v_category text := 'milk';
  v_remaining_units integer;
  v_item record;
  v_take integer;
  v_discount bigint := 0;
  v_bal bigint;
  v_net bigint;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.status <> 'delivered' THEN
    RETURN 0;
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_order.customer_id;

  -- Debit gross order amount idempotently
  PERFORM public.wallet_apply(
    v_order.customer_id,
    'delivery_debit',
    -v_order.gross_paise,
    'delivery:' || p_order_id::text,
    'order',
    p_order_id,
    'Delivery ' || v_order.delivery_date::text,
    NULL
  );

  -- Evaluate active intro_price offer
  SELECT * INTO v_offer
  FROM public.offers o
  WHERE o.type = 'intro_price'
    AND o.is_active = true
    AND now() BETWEEN o.starts_at AND o.ends_at
  ORDER BY o.created_at DESC
  LIMIT 1;

  IF FOUND THEN
    v_category := COALESCE(v_offer.config->>'category', 'milk');
    v_intro_price := COALESCE((v_offer.config->>'unit_price_paise')::bigint, 100);
    v_max_days := COALESCE((v_offer.config->>'days')::integer, 7);
    v_max_units := COALESCE((v_offer.config->>'max_units_per_day')::integer, 2);

    SELECT EXISTS (
      SELECT 1 FROM public.offer_redemptions r
      WHERE r.offer_id = v_offer.id
        AND r.customer_id = v_order.customer_id
        AND r.ref_type = 'enrollment'
    ) INTO v_enrolled;

    IF NOT v_enrolled THEN
      -- Check abuse controls: new subscriber + unique phone/address_key/device_id
      IF NOT EXISTS (
        SELECT 1 FROM public.orders prev_o
        WHERE prev_o.customer_id = v_order.customer_id
          AND prev_o.status = 'delivered'
          AND prev_o.id <> p_order_id
      )
      AND NOT EXISTS (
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
      ) THEN
        INSERT INTO public.offer_redemptions (offer_id, customer_id, ref_type, ref_id, discount_paise)
        VALUES (v_offer.id, v_order.customer_id, 'enrollment', v_order.customer_id, 0)
        ON CONFLICT (offer_id, ref_type, ref_id) DO NOTHING;
        v_enrolled := true;
      END IF;
    END IF;

    IF v_enrolled THEN
      SELECT COUNT(*)::integer INTO v_days_used
      FROM public.offer_redemptions r
      WHERE r.offer_id = v_offer.id
        AND r.customer_id = v_order.customer_id
        AND r.ref_type = 'order';

      IF v_days_used < v_max_days THEN
        v_remaining_units := v_max_units;
        FOR v_item IN
          SELECT oi.quantity, oi.unit_price_paise
          FROM public.order_items oi
          JOIN public.products p ON p.id = oi.product_id
          WHERE oi.order_id = p_order_id
            AND p.category = v_category
            AND oi.unit_price_paise > v_intro_price
          ORDER BY oi.unit_price_paise DESC
        LOOP
          EXIT WHEN v_remaining_units <= 0;
          v_take := LEAST(v_item.quantity, v_remaining_units);
          v_discount := v_discount + (v_take * (v_item.unit_price_paise - v_intro_price));
          v_remaining_units := v_remaining_units - v_take;
        END LOOP;

        IF v_discount > 0 THEN
          INSERT INTO public.offer_redemptions (offer_id, customer_id, ref_type, ref_id, discount_paise)
          VALUES (v_offer.id, v_order.customer_id, 'order', p_order_id, v_discount)
          ON CONFLICT (offer_id, ref_type, ref_id) DO NOTHING;

          IF FOUND THEN
            UPDATE public.orders
            SET discount_paise = discount_paise + v_discount
            WHERE id = p_order_id;

            PERFORM public.wallet_apply(
              v_order.customer_id,
              'offer_discount',
              v_discount,
              'offer:' || p_order_id::text || ':' || v_offer.id::text,
              'order',
              p_order_id,
              v_offer.name,
              NULL
            );
          END IF;
        END IF;
      END IF;
    END IF;
  END IF;

  SELECT COALESCE(balance_paise, 0) INTO v_bal
  FROM public.wallet_accounts
  WHERE customer_id = v_order.customer_id;

  SELECT (gross_paise - discount_paise) INTO v_net
  FROM public.orders
  WHERE id = p_order_id;

  UPDATE public.orders
  SET paid_in_full = (v_bal >= 0)
  WHERE id = p_order_id;

  INSERT INTO public.notifications (user_id, title, body)
  VALUES (
    v_order.customer_id,
    'Milk Delivered',
    format('Your order for %s was delivered. Charged ₹%s.', v_order.delivery_date, to_char(v_net / 100.0, 'FM999990.00'))
  );

  RETURN v_net;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_delivery_charge(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_route(p_date date DEFAULT public.ist_today())
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := public.auth_role();
  v_lockout timestamptz := public.lockout_at(p_date);
  v_stops jsonb;
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('rider', 'admin') THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_date <= public.ist_today() THEN
    PERFORM public.lock_day(p_date, false);
    PERFORM public.enforce_lockout(p_date);
  END IF;

  SELECT COALESCE(jsonb_agg(stop_obj ORDER BY seq, customer_name), '[]'::jsonb)
  INTO v_stops
  FROM (
    SELECT
      rs.seq,
      pr.name AS customer_name,
      jsonb_build_object(
        'order_id', o.id,
        'customer_id', o.customer_id,
        'customer_name', pr.name,
        'customer_phone', pr.phone,
        'route_id', rs.route_id,
        'seq', rs.seq,
        'address', rs.address_snapshot,
        'lat', rs.lat,
        'lng', rs.lng,
        'instructions', rs.instructions_snapshot,
        'status', o.status,
        'failure_reason', o.failure_reason,
        'gross_paise', o.gross_paise,
        'discount_paise', o.discount_paise,
        'items', (
          SELECT COALESCE(jsonb_agg(jsonb_build_object(
            'product_id', oi.product_id,
            'product_name', p.name,
            'unit_label', p.unit_label,
            'quantity', oi.quantity,
            'source', oi.source
          ) ORDER BY p.name), '[]'::jsonb)
          FROM public.order_items oi
          JOIN public.products p ON p.id = oi.product_id
          WHERE oi.order_id = o.id
        )
      ) AS stop_obj
    FROM public.route_stops rs
    JOIN public.orders o ON o.id = rs.order_id
    JOIN public.profiles pr ON pr.id = o.customer_id
    JOIN public.routes r ON r.id = rs.route_id
    WHERE rs.delivery_date = p_date
      AND (v_role = 'admin' OR r.rider_id = v_uid)
  ) q;

  RETURN jsonb_build_object(
    'delivery_date', p_date,
    'lockout_at', v_lockout,
    'lockout_time', public.get_setting_text('rider_lockout_time', '07:00'),
    'is_locked_out', (now() >= v_lockout),
    'server_now', now(),
    'stops', v_stops
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_load_summary(p_date date DEFAULT public.ist_today())
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := public.auth_role();
  v_is_locked boolean;
  v_items jsonb;
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('rider', 'admin') THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_date <= public.ist_today() THEN
    PERFORM public.lock_day(p_date, false);
  END IF;

  v_is_locked := EXISTS (SELECT 1 FROM public.day_locks WHERE delivery_date = p_date);

  IF v_is_locked THEN
    SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.category, t.product_name), '[]'::jsonb)
    INTO v_items
    FROM (
      SELECT
        p.id AS product_id,
        p.name AS product_name,
        p.category,
        p.unit_label,
        SUM(oi.quantity)::integer AS total_quantity
      FROM public.order_items oi
      JOIN public.orders o ON o.id = oi.order_id
      JOIN public.routes r ON r.id = o.route_id
      JOIN public.products p ON p.id = oi.product_id
      WHERE o.delivery_date = p_date
        AND (v_role = 'admin' OR r.rider_id = v_uid)
      GROUP BY p.id, p.name, p.category, p.unit_label
    ) t;
  ELSE
    SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.category, t.product_name), '[]'::jsonb)
    INTO v_items
    FROM (
      SELECT
        eo.product_id,
        eo.product_name,
        eo.category,
        eo.unit_label,
        SUM(eo.quantity)::integer AS total_quantity
      FROM public.effective_orders(p_date) eo
      JOIN public.routes r ON r.id = eo.route_id
      WHERE (v_role = 'admin' OR r.rider_id = v_uid)
      GROUP BY eo.product_id, eo.product_name, eo.category, eo.unit_label
    ) t;
  END IF;

  RETURN jsonb_build_object(
    'delivery_date', p_date,
    'is_locked', v_is_locked,
    'items', v_items
  );
END;
$$;
