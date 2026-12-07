BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(5);

DO $$
DECLARE
  v_c_paid uuid := gen_random_uuid();
  v_c_pause uuid := gen_random_uuid();
  v_c_skip uuid := gen_random_uuid();
  v_c_missed uuid := gen_random_uuid();
  v_prod uuid := gen_random_uuid();
  v_d date := public.ist_today() - 2;
BEGIN
  INSERT INTO auth.users (id, email)
  VALUES (v_c_paid, 's1@worli.test'), (v_c_pause, 's2@worli.test'), (v_c_skip, 's3@worli.test'), (v_c_missed, 's4@worli.test');

  INSERT INTO public.profiles (id, role, phone, name)
  VALUES
    (v_c_paid, 'consumer', '+919933000001', 'Streak Paid'),
    (v_c_pause, 'consumer', '+919933000002', 'Streak Pause'),
    (v_c_skip, 'consumer', '+919933000003', 'Streak Skip'),
    (v_c_missed, 'consumer', '+919933000004', 'Streak Missed');

  INSERT INTO public.wallet_accounts (customer_id, balance_paise)
  VALUES (v_c_paid, 10000), (v_c_pause, 10000), (v_c_skip, 10000), (v_c_missed, 10000);

  INSERT INTO public.products (id, name, category, unit_label, price_paise, is_active)
  VALUES (v_prod, 'Streak Milk', 'milk', '500 ml', 6000, true);

  INSERT INTO public.streaks (customer_id, current_streak, longest_streak, last_counted_date)
  VALUES
    (v_c_paid, 6, 6, v_d - 1),
    (v_c_pause, 5, 5, v_d - 1),
    (v_c_skip, 5, 5, v_d - 1),
    (v_c_missed, 5, 5, v_d - 1);

  -- Subscriptions for pause & skip customers
  INSERT INTO public.subscriptions (customer_id, product_id, quantity, frequency, start_date, status)
  VALUES
    (v_c_pause, v_prod, 1, 'daily', v_d - 5, 'active'),
    (v_c_skip, v_prod, 1, 'daily', v_d - 5, 'active');

  INSERT INTO public.subscription_exceptions (customer_id, kind, date_from, date_to)
  VALUES
    (v_c_pause, 'pause', v_d, v_d),
    (v_c_skip, 'skip', v_d, v_d);

  INSERT INTO public.day_locks (delivery_date, locked_at) VALUES (v_d, now() - interval '2 days') ON CONFLICT (delivery_date) DO NOTHING;

  INSERT INTO public.orders (customer_id, delivery_date, status, failure_reason, gross_paise, paid_in_full)
  VALUES
    (v_c_paid, v_d, 'delivered', NULL, 6000, true),
    (v_c_missed, v_d, 'not_delivered', 'missed_delivery_window', 6000, false);

  PERFORM public.finalize_day(v_d);
  -- Run finalize_day a second time to verify milestone/streak idempotency
  PERFORM public.finalize_day(v_d);

  PERFORM set_config('test.c_paid', v_c_paid::text, true);
  PERFORM set_config('test.c_pause', v_c_pause::text, true);
  PERFORM set_config('test.c_skip', v_c_skip::text, true);
  PERFORM set_config('test.c_missed', v_c_missed::text, true);
END $$;

SELECT is(
  (SELECT current_streak FROM public.streaks WHERE customer_id = current_setting('test.c_paid')::uuid),
  7,
  'Delivered & paid order increments streak from 6 to 7'
);

SELECT is(
  (SELECT COUNT(*)::integer FROM public.milestone_rewards WHERE customer_id = current_setting('test.c_paid')::uuid AND milestone = 7),
  1,
  '7-day milestone awarded exactly once even across repeated finalize_day'
);

SELECT is(
  (SELECT current_streak FROM public.streaks WHERE customer_id = current_setting('test.c_pause')::uuid),
  5,
  'Vacation pause preserves streak without incrementing'
);

SELECT is(
  (SELECT current_streak FROM public.streaks WHERE customer_id = current_setting('test.c_skip')::uuid),
  0,
  'Customer skip resets streak to 0'
);

SELECT is(
  (SELECT current_streak FROM public.streaks WHERE customer_id = current_setting('test.c_missed')::uuid),
  5,
  'Rider missed_delivery_window preserves streak neutrally'
);

SELECT * FROM finish();
ROLLBACK;
