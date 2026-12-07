-- 0004: IST time/cutoff helpers, effective_orders (single source of truth), lock_day, demand & route preview

CREATE OR REPLACE FUNCTION public.get_setting_text(p_key text, p_default text DEFAULT '')
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT value #>> '{}' FROM public.app_settings WHERE key = p_key),
    p_default
  );
$$;

CREATE OR REPLACE FUNCTION public.get_setting_int(p_key text, p_default integer DEFAULT 0)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT (value #>> '{}')::integer FROM public.app_settings WHERE key = p_key),
    p_default
  );
$$;

CREATE OR REPLACE FUNCTION public.get_setting_json(p_key text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (SELECT value FROM public.app_settings WHERE key = p_key);
$$;

CREATE OR REPLACE FUNCTION public.ist_now(p_now timestamptz DEFAULT now())
RETURNS timestamp
LANGUAGE sql
STABLE
AS $$
  SELECT p_now AT TIME ZONE 'Asia/Kolkata';
$$;

CREATE OR REPLACE FUNCTION public.ist_today(p_now timestamptz DEFAULT now())
RETURNS date
LANGUAGE sql
STABLE
AS $$
  SELECT (p_now AT TIME ZONE 'Asia/Kolkata')::date;
$$;

CREATE OR REPLACE FUNCTION public.cutoff_at(p_date date)
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (((p_date - 1)::timestamp + public.get_setting_text('order_cutoff_time', '20:00')::time) AT TIME ZONE 'Asia/Kolkata');
$$;

CREATE OR REPLACE FUNCTION public.lockout_at(p_date date)
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ((p_date::timestamp + public.get_setting_text('rider_lockout_time', '07:00')::time) AT TIME ZONE 'Asia/Kolkata');
$$;

CREATE OR REPLACE FUNCTION public.earliest_editable_date(p_now timestamptz DEFAULT now())
RETURNS date
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ist timestamp := p_now AT TIME ZONE 'Asia/Kolkata';
  v_today date := v_ist::date;
  v_cutoff time := public.get_setting_text('order_cutoff_time', '20:00')::time;
BEGIN
  IF v_ist::time < v_cutoff THEN
    RETURN v_today + 1;
  END IF;
  RETURN v_today + 2;
END;
$$;

-- Single source of truth for a customer's scheduled items on any date
CREATE OR REPLACE FUNCTION public.effective_orders(p_date date)
RETURNS TABLE (
  customer_id uuid,
  route_id uuid,
  route_seq integer,
  product_id uuid,
  product_name text,
  category text,
  unit_label text,
  unit_price_paise bigint,
  quantity integer,
  source text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  -- Subscription items (excluded if customer has skip or pause on p_date)
  SELECT
    s.customer_id,
    pr.route_id,
    COALESCE(pr.route_seq, 9999) AS route_seq,
    p.id AS product_id,
    p.name AS product_name,
    p.category,
    p.unit_label,
    p.price_paise AS unit_price_paise,
    CASE
      WHEN s.next_quantity_from IS NOT NULL
        AND s.next_quantity_from <= p_date
        AND s.next_quantity IS NOT NULL
      THEN s.next_quantity
      ELSE s.quantity
    END AS quantity,
    'subscription'::text AS source
  FROM public.subscriptions s
  JOIN public.profiles pr ON pr.id = s.customer_id
  JOIN public.products p ON p.id = s.product_id
  WHERE s.status = 'active'
    AND p.is_active = true
    AND s.start_date <= p_date
    AND (
      s.frequency = 'daily'
      OR (s.frequency = 'alternate' AND ((p_date - s.start_date) % 2) = 0)
      OR (s.frequency = 'weekdays' AND EXTRACT(ISODOW FROM p_date)::smallint = ANY(s.weekdays))
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.subscription_exceptions se
      WHERE se.customer_id = s.customer_id
        AND se.kind IN ('skip', 'pause')
        AND p_date BETWEEN se.date_from AND se.date_to
    )

  UNION ALL

  -- One-time add-ons (remain even if subscription is skipped)
  SELECT
    se.customer_id,
    pr.route_id,
    COALESCE(pr.route_seq, 9999) AS route_seq,
    p.id AS product_id,
    p.name AS product_name,
    p.category,
    p.unit_label,
    p.price_paise AS unit_price_paise,
    se.quantity,
    'addon'::text AS source
  FROM public.subscription_exceptions se
  JOIN public.profiles pr ON pr.id = se.customer_id
  JOIN public.products p ON p.id = se.product_id
  WHERE se.kind = 'addon'
    AND p.is_active = true
    AND p_date BETWEEN se.date_from AND se.date_to;
$$;

-- Idempotent day materialisation: orders, order_items, route_stops, day_locks
CREATE OR REPLACE FUNCTION public.lock_day(p_date date, p_force boolean DEFAULT false)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_rec record;
  v_order_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('lock_day:' || p_date::text));

  IF EXISTS (SELECT 1 FROM public.day_locks WHERE delivery_date = p_date) THEN
    RETURN true;
  END IF;

  IF NOT p_force AND v_now < public.cutoff_at(p_date) THEN
    RETURN false;
  END IF;

  FOR v_rec IN
    SELECT
      eo.customer_id,
      pr.route_id,
      COALESCE(pr.route_seq, 9999) AS route_seq,
      COALESCE(pr.address_line, '') AS address_snapshot,
      pr.lat,
      pr.lng,
      pr.delivery_instructions AS instructions_snapshot,
      SUM(eo.unit_price_paise * eo.quantity)::bigint AS gross_paise
    FROM public.effective_orders(p_date) eo
    JOIN public.profiles pr ON pr.id = eo.customer_id
    GROUP BY
      eo.customer_id,
      pr.route_id,
      pr.route_seq,
      pr.address_line,
      pr.lat,
      pr.lng,
      pr.delivery_instructions
  LOOP
    INSERT INTO public.orders (
      customer_id,
      delivery_date,
      route_id,
      status,
      gross_paise,
      locked_at
    )
    VALUES (
      v_rec.customer_id,
      p_date,
      v_rec.route_id,
      'scheduled',
      v_rec.gross_paise,
      v_now
    )
    ON CONFLICT (customer_id, delivery_date) DO NOTHING
    RETURNING id INTO v_order_id;

    IF v_order_id IS NULL THEN
      SELECT id INTO v_order_id
      FROM public.orders
      WHERE customer_id = v_rec.customer_id AND delivery_date = p_date;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.order_items WHERE order_id = v_order_id) THEN
      INSERT INTO public.order_items (order_id, product_id, quantity, unit_price_paise, source)
      SELECT
        v_order_id,
        eo.product_id,
        eo.quantity,
        eo.unit_price_paise,
        eo.source
      FROM public.effective_orders(p_date) eo
      WHERE eo.customer_id = v_rec.customer_id;
    END IF;

    IF v_rec.route_id IS NOT NULL THEN
      INSERT INTO public.route_stops (
        route_id,
        delivery_date,
        order_id,
        seq,
        address_snapshot,
        lat,
        lng,
        instructions_snapshot
      )
      VALUES (
        v_rec.route_id,
        p_date,
        v_order_id,
        v_rec.route_seq,
        v_rec.address_snapshot,
        v_rec.lat,
        v_rec.lng,
        v_rec.instructions_snapshot
      )
      ON CONFLICT (order_id) DO NOTHING;
    END IF;
  END LOOP;

  INSERT INTO public.day_locks (delivery_date, locked_at)
  VALUES (p_date, v_now)
  ON CONFLICT (delivery_date) DO NOTHING;

  RETURN true;
END;
$$;

-- Rider route preview (live from effective_orders before lock, immutable from route_stops after lock)
CREATE OR REPLACE FUNCTION public.get_route_preview(p_date date DEFAULT (public.ist_today() + 1))
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := public.auth_role();
  v_is_locked boolean;
  v_stops jsonb;
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('rider', 'admin') THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_date <= public.ist_today() + 1 THEN
    PERFORM public.lock_day(p_date, false);
  END IF;

  v_is_locked := EXISTS (SELECT 1 FROM public.day_locks WHERE delivery_date = p_date);

  IF v_is_locked THEN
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
  ELSE
    SELECT COALESCE(jsonb_agg(stop_obj ORDER BY seq, customer_name), '[]'::jsonb)
    INTO v_stops
    FROM (
      SELECT
        COALESCE(pr.route_seq, 9999) AS seq,
        pr.name AS customer_name,
        jsonb_build_object(
          'order_id', NULL,
          'customer_id', eo.customer_id,
          'customer_name', pr.name,
          'customer_phone', pr.phone,
          'route_id', eo.route_id,
          'seq', COALESCE(pr.route_seq, 9999),
          'address', COALESCE(pr.address_line, ''),
          'lat', pr.lat,
          'lng', pr.lng,
          'instructions', pr.delivery_instructions,
          'status', 'scheduled',
          'items', jsonb_agg(jsonb_build_object(
            'product_id', eo.product_id,
            'product_name', eo.product_name,
            'unit_label', eo.unit_label,
            'quantity', eo.quantity,
            'source', eo.source
          ) ORDER BY eo.product_name)
        ) AS stop_obj
      FROM public.effective_orders(p_date) eo
      JOIN public.profiles pr ON pr.id = eo.customer_id
      JOIN public.routes r ON r.id = eo.route_id
      WHERE eo.route_id IS NOT NULL
        AND (v_role = 'admin' OR r.rider_id = v_uid)
      GROUP BY
        eo.customer_id,
        pr.name,
        pr.phone,
        eo.route_id,
        pr.route_seq,
        pr.address_line,
        pr.lat,
        pr.lng,
        pr.delivery_instructions
    ) q;
  END IF;

  RETURN jsonb_build_object(
    'delivery_date', p_date,
    'is_locked', v_is_locked,
    'cutoff_time', public.get_setting_text('order_cutoff_time', '20:00'),
    'stops', v_stops
  );
END;
$$;

-- Admin demand sheet (live before lock, immutable after lock)
CREATE OR REPLACE FUNCTION public.admin_get_demand(p_date date DEFAULT (public.ist_today() + 1))
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_locked boolean;
  v_items jsonb;
  v_total_units integer := 0;
  v_total_paise bigint := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin role required';
  END IF;

  IF p_date <= public.ist_today() + 1 THEN
    PERFORM public.lock_day(p_date, false);
  END IF;

  v_is_locked := EXISTS (SELECT 1 FROM public.day_locks WHERE delivery_date = p_date);

  IF v_is_locked THEN
    SELECT
      COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.category, t.product_name), '[]'::jsonb),
      COALESCE(SUM(t.total_quantity), 0)::integer,
      COALESCE(SUM(t.total_paise), 0)::bigint
    INTO v_items, v_total_units, v_total_paise
    FROM (
      SELECT
        p.id AS product_id,
        p.name AS product_name,
        p.category,
        p.unit_label,
        SUM(oi.quantity)::integer AS total_quantity,
        SUM(oi.quantity * oi.unit_price_paise)::bigint AS total_paise,
        COUNT(DISTINCT o.customer_id)::integer AS customer_count
      FROM public.order_items oi
      JOIN public.orders o ON o.id = oi.order_id
      JOIN public.products p ON p.id = oi.product_id
      WHERE o.delivery_date = p_date
      GROUP BY p.id, p.name, p.category, p.unit_label
    ) t;
  ELSE
    SELECT
      COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.category, t.product_name), '[]'::jsonb),
      COALESCE(SUM(t.total_quantity), 0)::integer,
      COALESCE(SUM(t.total_paise), 0)::bigint
    INTO v_items, v_total_units, v_total_paise
    FROM (
      SELECT
        eo.product_id,
        eo.product_name,
        eo.category,
        eo.unit_label,
        SUM(eo.quantity)::integer AS total_quantity,
        SUM(eo.quantity * eo.unit_price_paise)::bigint AS total_paise,
        COUNT(DISTINCT eo.customer_id)::integer AS customer_count
      FROM public.effective_orders(p_date) eo
      GROUP BY eo.product_id, eo.product_name, eo.category, eo.unit_label
    ) t;
  END IF;

  RETURN jsonb_build_object(
    'delivery_date', p_date,
    'is_locked', v_is_locked,
    'cutoff_time', public.get_setting_text('order_cutoff_time', '20:00'),
    'total_units', v_total_units,
    'total_paise', v_total_paise,
    'items', v_items
  );
END;
$$;
