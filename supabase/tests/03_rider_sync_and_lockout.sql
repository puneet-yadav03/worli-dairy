BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(7);

DO $$
DECLARE
  v_rider uuid := gen_random_uuid();
  v_cust1 uuid := gen_random_uuid();
  v_cust2 uuid := gen_random_uuid();
  v_cust3 uuid := gen_random_uuid();
  v_route uuid := gen_random_uuid();
  v_prod uuid := gen_random_uuid();
  v_ord1 uuid := gen_random_uuid();
  v_ord2 uuid := gen_random_uuid();
  v_ord3 uuid := gen_random_uuid();
  v_anchor uuid := gen_random_uuid();
  v_today date := public.ist_today();
  v_lockout timestamptz;
BEGIN
  INSERT INTO auth.users (id, email)
  VALUES (v_rider, 'r_sync@worli.test'), (v_cust1, 'c1_sync@worli.test'), (v_cust2, 'c2_sync@worli.test'), (v_cust3, 'c3_sync@worli.test');

  INSERT INTO public.profiles (id, role, phone, name) VALUES (v_rider, 'rider', '+919922000001', 'Sync Rider');
  INSERT INTO public.routes (id, name, rider_id) VALUES (v_route, 'Sync Route', v_rider);
  INSERT INTO public.profiles (id, role, phone, name, route_id, route_seq)
  VALUES
    (v_cust1, 'consumer', '+919922000002', 'Sync C1', v_route, 1),
    (v_cust2, 'consumer', '+919922000003', 'Sync C2', v_route, 2),
    (v_cust3, 'consumer', '+919922000004', 'Sync C3', v_route, 3);

  INSERT INTO public.wallet_accounts (customer_id, balance_paise)
  VALUES (v_cust1, 50000), (v_cust2, 50000), (v_cust3, 50000);

  INSERT INTO public.products (id, name, category, unit_label, price_paise, is_active)
  VALUES (v_prod, 'Sync Milk', 'milk', '500 ml', 6000, true);

  INSERT INTO public.day_locks (delivery_date, locked_at, finalized_at)
  VALUES (v_today, now(), NULL)
  ON CONFLICT (delivery_date) DO UPDATE SET finalized_at = NULL;

  INSERT INTO public.orders (id, customer_id, delivery_date, route_id, status, gross_paise)
  VALUES
    (v_ord1, v_cust1, v_today, v_route, 'scheduled', 6000),
    (v_ord2, v_cust2, v_today, v_route, 'scheduled', 6000),
    (v_ord3, v_cust3, v_today, v_route, 'scheduled', 6000);

  INSERT INTO public.order_items (order_id, product_id, quantity, unit_price_paise, source)
  VALUES
    (v_ord1, v_prod, 1, 6000, 'subscription'),
    (v_ord2, v_prod, 1, 6000, 'subscription'),
    (v_ord3, v_prod, 1, 6000, 'subscription');

  -- Set lockout to 10 minutes AGO so we can deterministically test post-lockout anchor acceptance & rejection
  v_lockout := now() - interval '10 minutes';
  INSERT INTO public.app_settings (key, value)
  VALUES ('rider_lockout_time', to_jsonb(to_char(v_lockout AT TIME ZONE 'Asia/Kolkata', 'HH24:MI')))
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

  -- Anchor issued 30 minutes ago (20 minutes before lockout)
  INSERT INTO public.time_anchors (id, rider_id, server_time)
  VALUES (v_anchor, v_rider, now() - interval '30 minutes');

  PERFORM set_config('test.rider', v_rider::text, true);
  PERFORM set_config('test.cust1', v_cust1::text, true);
  PERFORM set_config('test.cust2', v_cust2::text, true);
  PERFORM set_config('test.cust3', v_cust3::text, true);
  PERFORM set_config('test.ord1', v_ord1::text, true);
  PERFORM set_config('test.ord2', v_ord2::text, true);
  PERFORM set_config('test.ord3', v_ord3::text, true);
  PERFORM set_config('test.anchor', v_anchor::text, true);
END $$;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('test.rider'), 'role', 'authenticated', 'app_metadata', json_build_object('role', 'rider'))::text, true);

-- 1. Anchored delivery 15m after anchor (= 15m ago, 5m before lockout), synced now (10m after lockout, inside 180m grace) -> accepted!
SELECT is(
  (public.sync_rider_action(
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000001'::uuid,
    current_setting('test.ord1')::uuid,
    'delivered',
    NULL,
    19.01,
    72.81,
    12.0,
    current_setting('test.anchor')::uuid,
    900000,
    now()
  )->>'result'),
  'applied',
  'Offline pre-lockout anchored delivery synced within grace is accepted'
);

-- 2. Replaying SAME event_id returns duplicate and does NOT double-debit wallet
SELECT is(
  (public.sync_rider_action(
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000001'::uuid,
    current_setting('test.ord1')::uuid,
    'delivered',
    NULL,
    19.01,
    72.81,
    12.0,
    current_setting('test.anchor')::uuid,
    900000,
    now()
  )->>'result'),
  'duplicate',
  'Replaying same event_id returns duplicate'
);

-- 3. Replaying DIFFERENT event_id on same delivered order returns duplicate and keeps single debit
SELECT is(
  (public.sync_rider_action(
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000002'::uuid,
    current_setting('test.ord1')::uuid,
    'delivered',
    NULL,
    19.01,
    72.81,
    12.0,
    current_setting('test.anchor')::uuid,
    900000,
    now()
  )->>'result'),
  'duplicate',
  'Different event_id on already-delivered order returns duplicate'
);

SELECT is(
  (SELECT balance_paise FROM public.wallet_accounts WHERE customer_id = current_setting('test.cust1')::uuid),
  44000::bigint,
  'Wallet debited exactly once across repeated syncs'
);

-- 4. Unverifiable time (elapsed_ms = NULL after reboot) -> rejected UNVERIFIED_TIME, zero debit
SELECT is(
  (public.sync_rider_action(
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000003'::uuid,
    current_setting('test.ord2')::uuid,
    'delivered',
    NULL,
    19.01,
    72.81,
    12.0,
    current_setting('test.anchor')::uuid,
    NULL,
    now()
  )->>'code'),
  'UNVERIFIED_TIME',
  'Unverifiable elapsed_ms=NULL after lockout is rejected with UNVERIFIED_TIME'
);

-- 5. not_delivered never charges wallet
SELECT is(
  (public.sync_rider_action(
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000004'::uuid,
    current_setting('test.ord3')::uuid,
    'not_delivered',
    'gate_locked',
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    now()
  )->>'result'),
  'applied',
  'not_delivered is applied'
);

SELECT is(
  (SELECT balance_paise FROM public.wallet_accounts WHERE customer_id = current_setting('test.cust3')::uuid),
  50000::bigint,
  'not_delivered never debits wallet'
);

SELECT * FROM finish();
ROLLBACK;
