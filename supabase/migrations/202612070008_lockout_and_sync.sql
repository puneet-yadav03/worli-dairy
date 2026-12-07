-- 0008: Server-enforced lockout, time anchors, and idempotent offline sync_rider_action

CREATE OR REPLACE FUNCTION public.enforce_lockout(p_date date DEFAULT public.ist_today())
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer := 0;
BEGIN
  IF now() < public.lockout_at(p_date) THEN
    RETURN 0;
  END IF;

  UPDATE public.orders
  SET status = 'not_delivered',
      failure_reason = 'missed_delivery_window'
  WHERE delivery_date = p_date
    AND status = 'scheduled';

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.issue_time_anchor()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_anchor public.time_anchors;
BEGIN
  IF v_uid IS NULL OR public.auth_role() NOT IN ('rider', 'admin') THEN
    RAISE EXCEPTION 'Rider role required';
  END IF;

  INSERT INTO public.time_anchors (rider_id, server_time)
  VALUES (v_uid, now())
  RETURNING * INTO v_anchor;

  RETURN jsonb_build_object(
    'anchor_id', v_anchor.id,
    'server_time', v_anchor.server_time
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_rider_action(
  p_event_id uuid,
  p_order_id uuid,
  p_action text,
  p_reason text DEFAULT NULL,
  p_lat double precision DEFAULT NULL,
  p_lng double precision DEFAULT NULL,
  p_accuracy_m double precision DEFAULT NULL,
  p_anchor_id uuid DEFAULT NULL,
  p_elapsed_ms bigint DEFAULT NULL,
  p_client_created_at timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_received timestamptz := now();
  v_existing public.rider_actions;
  v_order public.orders;
  v_rider_id uuid;
  v_stop_lat double precision;
  v_stop_lng double precision;
  v_finalized_at timestamptz;
  v_lockout timestamptz;
  v_grace_mins integer;
  v_max_age_mins integer;
  v_anchor public.time_anchors;
  v_est timestamptz;
  v_verification text := NULL;
  v_accepted_time timestamptz := NULL;
  v_flags text[] := '{}';
  v_charged bigint := 0;
BEGIN
  IF v_uid IS NULL OR public.auth_role() NOT IN ('rider', 'admin') THEN
    RAISE EXCEPTION 'Rider role required';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('rider_action:' || p_event_id::text));

  -- 1. Event-level idempotency check
  SELECT * INTO v_existing FROM public.rider_actions WHERE id = p_event_id;
  IF FOUND THEN
    SELECT * INTO v_order FROM public.orders WHERE id = v_existing.order_id;
    RETURN jsonb_build_object(
      'result', 'duplicate',
      'code', COALESCE(v_existing.result_code, 'DUPLICATE_EVENT'),
      'order_status', v_order.status,
      'charged_paise', COALESCE(v_order.gross_paise - v_order.discount_paise, 0)
    );
  END IF;

  -- 2. Lock order & verify rider route ownership
  SELECT o.*, r.rider_id, rs.lat AS stop_lat, rs.lng AS stop_lng
  INTO v_order.id, v_order.customer_id, v_order.delivery_date, v_order.route_id, v_order.status,
       v_order.failure_reason, v_order.gross_paise, v_order.discount_paise, v_order.paid_in_full,
       v_order.accepted_event_time, v_order.verification, v_order.locked_at,
       v_rider_id, v_stop_lat, v_stop_lng
  FROM public.orders o
  LEFT JOIN public.routes r ON r.id = o.route_id
  LEFT JOIN public.route_stops rs ON rs.order_id = o.id
  WHERE o.id = p_order_id
  FOR UPDATE OF o;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('result', 'rejected', 'code', 'ORDER_NOT_FOUND', 'order_status', NULL, 'charged_paise', 0);
  END IF;

  IF public.auth_role() <> 'admin' AND v_rider_id IS DISTINCT FROM v_uid THEN
    INSERT INTO public.rider_actions (
      id, rider_id, order_id, action, reason, lat, lng, accuracy_m,
      anchor_id, elapsed_ms, client_created_at, received_at, result, result_code
    ) VALUES (
      p_event_id, v_uid, p_order_id, p_action, p_reason, p_lat, p_lng, p_accuracy_m,
      p_anchor_id, p_elapsed_ms, p_client_created_at, v_received, 'rejected', 'FORBIDDEN_ROUTE'
    ) ON CONFLICT (id) DO NOTHING;
    RETURN jsonb_build_object('result', 'rejected', 'code', 'FORBIDDEN_ROUTE', 'order_status', v_order.status, 'charged_paise', 0);
  END IF;

  IF v_order.status = 'delivered' THEN
    INSERT INTO public.rider_actions (
      id, rider_id, order_id, action, reason, lat, lng, accuracy_m,
      anchor_id, elapsed_ms, client_created_at, received_at, result, result_code
    ) VALUES (
      p_event_id, v_uid, p_order_id, p_action, p_reason, p_lat, p_lng, p_accuracy_m,
      p_anchor_id, p_elapsed_ms, p_client_created_at, v_received, 'duplicate', 'ALREADY_DELIVERED'
    ) ON CONFLICT (id) DO NOTHING;
    RETURN jsonb_build_object(
      'result', 'duplicate',
      'code', 'ALREADY_DELIVERED',
      'order_status', 'delivered',
      'charged_paise', (v_order.gross_paise - v_order.discount_paise)
    );
  END IF;

  SELECT finalized_at INTO v_finalized_at
  FROM public.day_locks
  WHERE delivery_date = v_order.delivery_date;

  IF v_order.delivery_date <> public.ist_today() OR v_finalized_at IS NOT NULL THEN
    INSERT INTO public.rider_actions (
      id, rider_id, order_id, action, reason, lat, lng, accuracy_m,
      anchor_id, elapsed_ms, client_created_at, received_at, result, result_code
    ) VALUES (
      p_event_id, v_uid, p_order_id, p_action, p_reason, p_lat, p_lng, p_accuracy_m,
      p_anchor_id, p_elapsed_ms, p_client_created_at, v_received, 'rejected', 'DAY_FINALIZED'
    ) ON CONFLICT (id) DO NOTHING;
    RETURN jsonb_build_object('result', 'rejected', 'code', 'DAY_FINALIZED', 'order_status', v_order.status, 'charged_paise', 0);
  END IF;

  -- 3. Not delivered branch
  IF p_action = 'not_delivered' THEN
    IF p_reason NOT IN ('customer_unavailable', 'gate_locked', 'address_not_found') THEN
      INSERT INTO public.rider_actions (
        id, rider_id, order_id, action, reason, client_created_at, received_at, result, result_code
      ) VALUES (
        p_event_id, v_uid, p_order_id, p_action, p_reason, p_client_created_at, v_received, 'rejected', 'INVALID_REASON'
      ) ON CONFLICT (id) DO NOTHING;
      RETURN jsonb_build_object('result', 'rejected', 'code', 'INVALID_REASON', 'order_status', v_order.status, 'charged_paise', 0);
    END IF;

    IF v_order.status = 'not_delivered' THEN
      INSERT INTO public.rider_actions (
        id, rider_id, order_id, action, reason, client_created_at, received_at, result, result_code
      ) VALUES (
        p_event_id, v_uid, p_order_id, p_action, p_reason, p_client_created_at, v_received, 'duplicate', 'ALREADY_NOT_DELIVERED'
      ) ON CONFLICT (id) DO NOTHING;
      RETURN jsonb_build_object('result', 'duplicate', 'code', 'ALREADY_NOT_DELIVERED', 'order_status', 'not_delivered', 'charged_paise', 0);
    END IF;

    UPDATE public.orders
    SET status = 'not_delivered',
        failure_reason = p_reason
    WHERE id = p_order_id;

    INSERT INTO public.notifications (user_id, title, body)
    VALUES (
      v_order.customer_id,
      'Delivery Not Completed',
      format('Today (%s) delivery marked not delivered (%s). You were not charged.', v_order.delivery_date, replace(p_reason, '_', ' '))
    );

    INSERT INTO public.rider_actions (
      id, rider_id, order_id, action, reason, client_created_at, received_at, result, result_code
    ) VALUES (
      p_event_id, v_uid, p_order_id, p_action, p_reason, p_client_created_at, v_received, 'applied', 'OK'
    ) ON CONFLICT (id) DO NOTHING;

    RETURN jsonb_build_object('result', 'applied', 'code', 'OK', 'order_status', 'not_delivered', 'charged_paise', 0);
  END IF;

  -- 4. Delivered branch
  IF p_action <> 'delivered' THEN
    RETURN jsonb_build_object('result', 'rejected', 'code', 'INVALID_ACTION', 'order_status', v_order.status, 'charged_paise', 0);
  END IF;

  IF p_lat IS NULL OR p_lng IS NULL THEN
    INSERT INTO public.rider_actions (
      id, rider_id, order_id, action, client_created_at, received_at, result, result_code
    ) VALUES (
      p_event_id, v_uid, p_order_id, p_action, p_client_created_at, v_received, 'rejected', 'GPS_REQUIRED'
    ) ON CONFLICT (id) DO NOTHING;
    RETURN jsonb_build_object('result', 'rejected', 'code', 'GPS_REQUIRED', 'order_status', v_order.status, 'charged_paise', 0);
  END IF;

  v_lockout := public.lockout_at(v_order.delivery_date);
  v_grace_mins := public.get_setting_int('sync_grace_minutes', 180);
  v_max_age_mins := public.get_setting_int('anchor_max_age_minutes', 360);

  IF v_received < v_lockout THEN
    v_verification := 'online';
    v_accepted_time := v_received;
  ELSE
    IF v_received > v_lockout + (v_grace_mins || ' minutes')::interval THEN
      INSERT INTO public.rider_actions (
        id, rider_id, order_id, action, lat, lng, accuracy_m, anchor_id, elapsed_ms,
        client_created_at, received_at, result, result_code
      ) VALUES (
        p_event_id, v_uid, p_order_id, p_action, p_lat, p_lng, p_accuracy_m, p_anchor_id, p_elapsed_ms,
        p_client_created_at, v_received, 'rejected', 'GRACE_EXPIRED'
      ) ON CONFLICT (id) DO NOTHING;
      RETURN jsonb_build_object('result', 'rejected', 'code', 'GRACE_EXPIRED', 'order_status', v_order.status, 'charged_paise', 0);
    END IF;

    IF p_anchor_id IS NULL AND p_elapsed_ms IS NULL THEN
      INSERT INTO public.rider_actions (
        id, rider_id, order_id, action, lat, lng, accuracy_m,
        client_created_at, received_at, result, result_code
      ) VALUES (
        p_event_id, v_uid, p_order_id, p_action, p_lat, p_lng, p_accuracy_m,
        p_client_created_at, v_received, 'rejected', 'LOCKED_OUT'
      ) ON CONFLICT (id) DO NOTHING;
      RETURN jsonb_build_object('result', 'rejected', 'code', 'LOCKED_OUT', 'order_status', v_order.status, 'charged_paise', 0);
    END IF;

    SELECT * INTO v_anchor
    FROM public.time_anchors
    WHERE id = p_anchor_id AND rider_id = v_uid;

    IF NOT FOUND
       OR p_elapsed_ms IS NULL
       OR p_elapsed_ms < 0
       OR p_elapsed_ms > (v_max_age_mins::bigint * 60000::bigint)
    THEN
      INSERT INTO public.rider_actions (
        id, rider_id, order_id, action, lat, lng, accuracy_m, anchor_id, elapsed_ms,
        client_created_at, received_at, result, result_code
      ) VALUES (
        p_event_id, v_uid, p_order_id, p_action, p_lat, p_lng, p_accuracy_m, p_anchor_id, p_elapsed_ms,
        p_client_created_at, v_received, 'rejected', 'UNVERIFIED_TIME'
      ) ON CONFLICT (id) DO NOTHING;
      RETURN jsonb_build_object('result', 'rejected', 'code', 'UNVERIFIED_TIME', 'order_status', v_order.status, 'charged_paise', 0);
    END IF;

    v_est := v_anchor.server_time + (p_elapsed_ms::text || ' milliseconds')::interval;

    IF v_est > (v_received + interval '60 seconds') THEN
      INSERT INTO public.rider_actions (
        id, rider_id, order_id, action, lat, lng, accuracy_m, anchor_id, elapsed_ms, est_event_time,
        client_created_at, received_at, result, result_code
      ) VALUES (
        p_event_id, v_uid, p_order_id, p_action, p_lat, p_lng, p_accuracy_m, p_anchor_id, p_elapsed_ms, v_est,
        p_client_created_at, v_received, 'rejected', 'UNVERIFIED_TIME'
      ) ON CONFLICT (id) DO NOTHING;
      RETURN jsonb_build_object('result', 'rejected', 'code', 'UNVERIFIED_TIME', 'order_status', v_order.status, 'charged_paise', 0);
    END IF;

    IF v_est > v_lockout THEN
      INSERT INTO public.rider_actions (
        id, rider_id, order_id, action, lat, lng, accuracy_m, anchor_id, elapsed_ms, est_event_time,
        client_created_at, received_at, result, result_code
      ) VALUES (
        p_event_id, v_uid, p_order_id, p_action, p_lat, p_lng, p_accuracy_m, p_anchor_id, p_elapsed_ms, v_est,
        p_client_created_at, v_received, 'rejected', 'LOCKED_OUT'
      ) ON CONFLICT (id) DO NOTHING;
      RETURN jsonb_build_object('result', 'rejected', 'code', 'LOCKED_OUT', 'order_status', v_order.status, 'charged_paise', 0);
    END IF;

    v_verification := 'anchored';
    v_accepted_time := v_est;
    v_flags := array_append(v_flags, 'late_synced');
  END IF;

  IF v_stop_lat IS NOT NULL AND v_stop_lng IS NOT NULL THEN
    IF public.haversine_meters(p_lat, p_lng, v_stop_lat, v_stop_lng) > 300.0 THEN
      v_flags := array_append(v_flags, 'gps_far_from_customer');
    END IF;
  END IF;

  UPDATE public.orders
  SET status = 'delivered',
      failure_reason = NULL,
      accepted_event_time = v_accepted_time,
      verification = v_verification
  WHERE id = p_order_id;

  v_charged := public.apply_delivery_charge(p_order_id);

  INSERT INTO public.rider_actions (
    id, rider_id, order_id, action, lat, lng, accuracy_m, anchor_id, elapsed_ms,
    est_event_time, client_created_at, received_at, verification, result, result_code, audit_flags
  ) VALUES (
    p_event_id, v_uid, p_order_id, p_action, p_lat, p_lng, p_accuracy_m, p_anchor_id, p_elapsed_ms,
    v_est, p_client_created_at, v_received, v_verification, 'applied', 'OK', v_flags
  ) ON CONFLICT (id) DO NOTHING;

  RETURN jsonb_build_object(
    'result', 'applied',
    'code', 'OK',
    'order_status', 'delivered',
    'charged_paise', v_charged
  );
END;
$$;
