-- 0010: Streaks, milestone rewards, finalize_day, consumer get_home, notifications, and conditional pg_cron

CREATE OR REPLACE FUNCTION public.finalize_day(p_date date DEFAULT public.ist_today())
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_grace_mins integer := public.get_setting_int('sync_grace_minutes', 180);
  v_deadline timestamptz := public.lockout_at(p_date) + (v_grace_mins || ' minutes')::interval;
  v_milestones jsonb := public.get_setting_json('milestones');
  v_lock public.day_locks;
  v_cust record;
  v_order public.orders;
  v_streak public.streaks;
  v_new_streak integer;
  v_longest integer;
  v_had_scheduled_sub boolean;
  v_is_paused boolean;
  v_is_skipped boolean;
  v_m integer;
  v_reward bigint;
BEGIN
  IF now() < v_deadline THEN
    RETURN false;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('finalize_day:' || p_date::text));

  PERFORM public.lock_day(p_date, false);
  PERFORM public.enforce_lockout(p_date);

  SELECT * INTO v_lock FROM public.day_locks WHERE delivery_date = p_date FOR UPDATE;
  IF NOT FOUND OR v_lock.finalized_at IS NOT NULL THEN
    RETURN false;
  END IF;

  FOR v_cust IN
    SELECT id FROM public.profiles WHERE role = 'consumer'
  LOOP
    INSERT INTO public.streaks (customer_id, current_streak, longest_streak)
    VALUES (v_cust.id, 0, 0)
    ON CONFLICT (customer_id) DO NOTHING;

    SELECT * INTO v_streak
    FROM public.streaks
    WHERE customer_id = v_cust.id
    FOR UPDATE;

    IF v_streak.last_counted_date IS NOT NULL AND v_streak.last_counted_date >= p_date THEN
      CONTINUE;
    END IF;

    SELECT * INTO v_order
    FROM public.orders
    WHERE customer_id = v_cust.id AND delivery_date = p_date;

    IF FOUND THEN
      IF v_order.status = 'delivered' AND COALESCE(v_order.paid_in_full, false) = true THEN
        v_new_streak := v_streak.current_streak + 1;
        v_longest := GREATEST(v_streak.longest_streak, v_new_streak);
        UPDATE public.streaks
        SET current_streak = v_new_streak,
            longest_streak = v_longest,
            last_counted_date = p_date
        WHERE customer_id = v_cust.id;

        FOREACH v_m IN ARRAY ARRAY[7, 30, 90] LOOP
          IF v_new_streak >= v_m THEN
            v_reward := COALESCE((v_milestones ->> v_m::text)::bigint, 0);
            IF v_reward > 0 THEN
              INSERT INTO public.milestone_rewards (customer_id, milestone, reward_paise)
              VALUES (v_cust.id, v_m, v_reward)
              ON CONFLICT (customer_id, milestone) DO NOTHING;

              IF FOUND THEN
                PERFORM public.wallet_apply(
                  v_cust.id,
                  'milestone_reward',
                  v_reward,
                  'milestone:' || v_cust.id::text || ':' || v_m::text,
                  'milestone',
                  NULL,
                  v_m::text || '-day delivery streak milestone reward',
                  NULL
                );

                INSERT INTO public.notifications (user_id, title, body)
                VALUES (
                  v_cust.id,
                  format('%s-Day Streak Unlocked!', v_m),
                  format('Congrats on %s consecutive paid deliveries! ₹%s credited to your wallet.', v_m, to_char(v_reward / 100.0, 'FM999990'))
                );
              END IF;
            END IF;
          END IF;
        END LOOP;
      ELSIF v_order.status = 'not_delivered' AND v_order.failure_reason = 'missed_delivery_window' THEN
        -- Rider-side fault: neutral (streak preserved)
        UPDATE public.streaks
        SET last_counted_date = p_date
        WHERE customer_id = v_cust.id;
      ELSE
        -- Failed payment or customer-side not_delivered: reset
        UPDATE public.streaks
        SET current_streak = 0,
            last_counted_date = p_date
        WHERE customer_id = v_cust.id;
      END IF;
    ELSE
      -- Check if customer had a scheduled subscription day ignoring exceptions
      SELECT EXISTS (
        SELECT 1 FROM public.subscriptions s
        WHERE s.customer_id = v_cust.id
          AND s.status = 'active'
          AND s.start_date <= p_date
          AND (
            s.frequency = 'daily'
            OR (s.frequency = 'alternate' AND ((p_date - s.start_date) % 2) = 0)
            OR (s.frequency = 'weekdays' AND EXTRACT(ISODOW FROM p_date)::smallint = ANY(s.weekdays))
          )
      ) INTO v_had_scheduled_sub;

      IF v_had_scheduled_sub THEN
        SELECT EXISTS (
          SELECT 1 FROM public.subscription_exceptions se
          WHERE se.customer_id = v_cust.id AND se.kind = 'pause' AND p_date BETWEEN se.date_from AND se.date_to
        ) INTO v_is_paused;

        SELECT EXISTS (
          SELECT 1 FROM public.subscription_exceptions se
          WHERE se.customer_id = v_cust.id AND se.kind = 'skip' AND p_date BETWEEN se.date_from AND se.date_to
        ) INTO v_is_skipped;

        IF v_is_paused THEN
          -- Vacation pause preserves streak without increment
          UPDATE public.streaks SET last_counted_date = p_date WHERE customer_id = v_cust.id;
        ELSIF v_is_skipped THEN
          -- Customer skip resets streak
          UPDATE public.streaks SET current_streak = 0, last_counted_date = p_date WHERE customer_id = v_cust.id;
        END IF;
      END IF;
    END IF;
  END LOOP;

  UPDATE public.day_locks
  SET finalized_at = now()
  WHERE delivery_date = p_date;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_home()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := public.ist_today();
  v_tomorrow date := public.ist_today() + 1;
  v_wallet jsonb;
  v_streak public.streaks;
  v_milestones jsonb := public.get_setting_json('milestones');
  v_next_m integer := NULL;
  v_next_reward bigint := 0;
  v_earned integer[];
  v_next_deliv_date date := v_tomorrow;
  v_next_items jsonb := '[]'::jsonb;
  v_next_status text := 'none';
  v_notifs jsonb;
  v_unread integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  PERFORM public.finalize_day(v_today - 1);
  PERFORM public.finalize_day(v_today);

  v_wallet := public.get_wallet_summary();

  SELECT * INTO v_streak FROM public.streaks WHERE customer_id = v_uid;
  SELECT COALESCE(array_agg(milestone ORDER BY milestone), '{}')
  INTO v_earned
  FROM public.milestone_rewards
  WHERE customer_id = v_uid;

  IF COALESCE(v_streak.current_streak, 0) < 7 AND NOT (7 = ANY(v_earned)) THEN
    v_next_m := 7;
  ELSIF COALESCE(v_streak.current_streak, 0) < 30 AND NOT (30 = ANY(v_earned)) THEN
    v_next_m := 30;
  ELSIF COALESCE(v_streak.current_streak, 0) < 90 AND NOT (90 = ANY(v_earned)) THEN
    v_next_m := 90;
  END IF;

  IF v_next_m IS NOT NULL THEN
    v_next_reward := COALESCE((v_milestones ->> v_next_m::text)::bigint, 0);
  END IF;

  -- Determine next delivery (today if still scheduled, else tomorrow)
  IF EXISTS (SELECT 1 FROM public.orders WHERE customer_id = v_uid AND delivery_date = v_today AND status = 'scheduled') THEN
    v_next_deliv_date := v_today;
    v_next_status := 'scheduled';
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'product_name', p.name, 'unit_label', p.unit_label, 'quantity', oi.quantity
    )), '[]'::jsonb)
    INTO v_next_items
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    JOIN public.products p ON p.id = oi.product_id
    WHERE o.customer_id = v_uid AND o.delivery_date = v_today;
  ELSE
    v_next_deliv_date := v_tomorrow;
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'product_name', eo.product_name, 'unit_label', eo.unit_label, 'quantity', eo.quantity
    )), '[]'::jsonb)
    INTO v_next_items
    FROM public.effective_orders(v_tomorrow) eo
    WHERE eo.customer_id = v_uid;

    IF jsonb_array_length(v_next_items) > 0 THEN
      v_next_status := 'scheduled';
    ELSIF EXISTS (
      SELECT 1 FROM public.subscription_exceptions se
      WHERE se.customer_id = v_uid AND se.kind = 'skip' AND v_tomorrow BETWEEN se.date_from AND se.date_to
    ) THEN
      v_next_status := 'skipped';
    ELSIF EXISTS (
      SELECT 1 FROM public.subscription_exceptions se
      WHERE se.customer_id = v_uid AND se.kind = 'pause' AND v_tomorrow BETWEEN se.date_from AND se.date_to
    ) THEN
      v_next_status := 'paused';
    END IF;
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'title', n.title,
    'body', n.body,
    'read_at', n.read_at,
    'created_at', n.created_at
  ) ORDER BY n.created_at DESC), '[]'::jsonb)
  INTO v_notifs
  FROM (
    SELECT * FROM public.notifications
    WHERE user_id = v_uid
    ORDER BY created_at DESC
    LIMIT 10
  ) n;

  SELECT COUNT(*)::integer INTO v_unread
  FROM public.notifications
  WHERE user_id = v_uid AND read_at IS NULL;

  RETURN jsonb_build_object(
    'balance_paise', v_wallet->'balance_paise',
    'days_covered', v_wallet->'days_covered',
    'low_balance', v_wallet->'low_balance',
    'streak', jsonb_build_object(
      'current', COALESCE(v_streak.current_streak, 0),
      'longest', COALESCE(v_streak.longest_streak, 0),
      'earned_milestones', v_earned,
      'next_milestone', v_next_m,
      'next_milestone_reward_paise', v_next_reward
    ),
    'next_delivery', jsonb_build_object(
      'date', v_next_deliv_date,
      'status', v_next_status,
      'items', v_next_items
    ),
    'cutoff_time', public.get_setting_text('order_cutoff_time', '20:00'),
    'unread_notifications', v_unread,
    'notifications', v_notifs
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_notifications_read()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.notifications
  SET read_at = now()
  WHERE user_id = auth.uid() AND read_at IS NULL;
$$;

-- Conditional pg_cron setup (safe if pg_cron extension is unavailable on local/restricted plans)
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
  PERFORM cron.schedule(
    'worli-dairy-minute-tick',
    '* * * * *',
    $cron$
      SELECT public.lock_day(public.ist_today() + 1, false);
      SELECT public.enforce_lockout(public.ist_today());
      SELECT public.finalize_day(public.ist_today() - 1);
      SELECT public.finalize_day(public.ist_today());
    $cron$
  );
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron skipped (lazy RPC fallback active): %', SQLERRM;
END;
$$;
