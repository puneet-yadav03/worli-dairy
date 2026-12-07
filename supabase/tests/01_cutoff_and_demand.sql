BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(8);

-- Test earliest_editable_date across IST cutoff boundary & configurable cutoff
SELECT is(
  public.earliest_editable_date('2026-12-07T14:29:59Z'::timestamptz),
  '2026-12-08'::date,
  '19:59:59 IST before 20:00 cutoff gives tomorrow (+1)'
);

SELECT is(
  public.earliest_editable_date('2026-12-07T14:30:00Z'::timestamptz),
  '2026-12-09'::date,
  '20:00:00 IST at 20:00 cutoff gives day after tomorrow (+2)'
);

SELECT is(
  public.earliest_editable_date('2026-12-07T19:00:00Z'::timestamptz),
  '2026-12-09'::date,
  '00:30 IST on 2026-12-08 still gives +1 (2026-12-09)'
);

-- Seed isolated test entities
DO $$
DECLARE
  v_admin uuid := gen_random_uuid();
  v_rider uuid := gen_random_uuid();
  v_cust uuid := gen_random_uuid();
  v_route uuid := gen_random_uuid();
  v_prod uuid := gen_random_uuid();
  v_target date := public.ist_today() + 5;
  v_demand_before integer;
  v_demand_after integer;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (v_admin, 't_admin@worli.test'), (v_rider, 't_rider@worli.test'), (v_cust, 't_cust@worli.test');
  INSERT INTO public.profiles (id, role, phone, name) VALUES (v_admin, 'admin', '+919900000001', 'T Admin');
  INSERT INTO public.profiles (id, role, phone, name) VALUES (v_rider, 'rider', '+919900000002', 'T Rider');
  INSERT INTO public.routes (id, name, rider_id) VALUES (v_route, 'T Route 1', v_rider);
  INSERT INTO public.profiles (id, role, phone, name, address_line, route_id, route_seq)
    VALUES (v_cust, 'consumer', '+919900000003', 'T Cust', 'Worli Flat 1', v_route, 1);
  INSERT INTO public.products (id, name, category, unit_label, price_paise, is_active)
    VALUES (v_prod, 'Test Milk', 'milk', '500 ml', 6000, true);
  INSERT INTO public.subscriptions (customer_id, product_id, quantity, frequency, start_date, status)
    VALUES (v_cust, v_prod, 2, 'daily', v_target - 1, 'active');

  PERFORM set_config('test.v_cust', v_cust::text, true);
  PERFORM set_config('test.v_admin', v_admin::text, true);
  PERFORM set_config('test.v_rider', v_rider::text, true);
  PERFORM set_config('test.v_prod', v_prod::text, true);
  PERFORM set_config('test.v_target', v_target::text, true);
END $$;

-- Before skip: effective_orders has 2 units
SELECT is(
  (SELECT COALESCE(SUM(quantity), 0)::integer FROM public.effective_orders(current_setting('test.v_target')::date) WHERE customer_id = current_setting('test.v_cust')::uuid),
  2,
  'effective_orders returns 2 units before skip'
);

-- Consumer skips v_target -> effective_orders drops to 0 and route preview stop disappears
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('test.v_cust'), 'role', 'authenticated', 'app_metadata', json_build_object('role', 'consumer'))::text, true);
SELECT public.skip_day(current_setting('test.v_target')::date);

SELECT is(
  (SELECT COALESCE(SUM(quantity), 0)::integer FROM public.effective_orders(current_setting('test.v_target')::date) WHERE customer_id = current_setting('test.v_cust')::uuid),
  0,
  'skip_day removes subscription quantity from effective_orders'
);

-- Unskip (delete exception) then lock_day, then add a late skip -> locked demand stays frozen
DELETE FROM public.subscription_exceptions WHERE customer_id = current_setting('test.v_cust')::uuid;
SELECT public.lock_day(current_setting('test.v_target')::date, true);

SELECT is(
  (SELECT COUNT(*)::integer FROM public.day_locks WHERE delivery_date = current_setting('test.v_target')::date),
  1,
  'lock_day creates day_locks record'
);

SELECT public.skip_day(current_setting('test.v_target')::date);

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('test.v_admin'), 'role', 'authenticated', 'app_metadata', json_build_object('role', 'admin'))::text, true);
SELECT is(
  (SELECT COALESCE(SUM((item->>'total_quantity')::integer), 0)::integer
   FROM jsonb_array_elements(public.admin_get_demand(current_setting('test.v_target')::date)->'items') item
   WHERE item->>'product_id' = current_setting('test.v_prod')),
  2,
  'lock_day freezes admin demand even if consumer inserts skip afterwards'
);

SELECT is(
  (public.admin_get_demand(current_setting('test.v_target')::date)->>'is_locked')::boolean,
  true,
  'admin_get_demand reports is_locked=true after lock_day'
);

SELECT * FROM finish();
ROLLBACK;
