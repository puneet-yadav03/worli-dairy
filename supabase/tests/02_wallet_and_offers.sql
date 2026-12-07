BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(5);

DO $$
DECLARE
  v_cust1 uuid := gen_random_uuid();
  v_cust2 uuid := gen_random_uuid();
  v_prod uuid := gen_random_uuid();
  v_order_id uuid := gen_random_uuid();
  v_offer_bonus uuid := gen_random_uuid();
  v_offer_intro uuid := gen_random_uuid();
BEGIN
  INSERT INTO auth.users (id, email) VALUES (v_cust1, 'w_c1@worli.test'), (v_cust2, 'w_c2@worli.test');
  INSERT INTO public.profiles (id, role, phone, name, address_key, device_id)
    VALUES (v_cust1, 'consumer', '+919911000001', 'W Cust 1', 'addr_same_hash', 'dev_same');
  INSERT INTO public.profiles (id, role, phone, name, address_key, device_id)
    VALUES (v_cust2, 'consumer', '+919911000002', 'W Cust 2', 'addr_same_hash', 'dev_other');
  INSERT INTO public.wallet_accounts (customer_id, balance_paise) VALUES (v_cust1, 0), (v_cust2, 0);
  INSERT INTO public.products (id, name, category, unit_label, price_paise, is_active)
    VALUES (v_prod, 'Cow Milk Test', 'milk', '500 ml', 6000, true);

  INSERT INTO public.offers (id, name, type, config, starts_at, ends_at, is_active, usage_limit_per_customer)
    VALUES (v_offer_bonus, 'Bonus 100', 'recharge_bonus', '{"min_recharge_paise":200000,"bonus_paise":10000}'::jsonb, now() - interval '1 day', now() + interval '10 days', true, 1);

  INSERT INTO public.offers (id, name, type, config, starts_at, ends_at, is_active, usage_limit_per_customer)
    VALUES (v_offer_intro, 'Intro 1 Re', 'intro_price', '{"category":"milk","unit_price_paise":100,"days":7,"max_units_per_day":2}'::jsonb, now() - interval '1 day', now() + interval '10 days', true, 1);

  INSERT INTO public.recharge_payments (customer_id, amount_paise, razorpay_order_id, status)
    VALUES (v_cust1, 200000, 'order_rzp_1', 'created'),
           (v_cust1, 200000, 'order_rzp_2', 'created');

  -- Order for cust1 (3 units of ₹60 milk -> intro caps at 2 units -> discount 2*(6000-100)=11800)
  INSERT INTO public.orders (id, customer_id, delivery_date, status, gross_paise)
    VALUES (v_order_id, v_cust1, public.ist_today(), 'delivered', 18000);
  INSERT INTO public.order_items (order_id, product_id, quantity, unit_price_paise, source)
    VALUES (v_order_id, v_prod, 3, 6000, 'subscription');

  PERFORM set_config('test.cust1', v_cust1::text, true);
  PERFORM set_config('test.cust2', v_cust2::text, true);
  PERFORM set_config('test.prod', v_prod::text, true);
  PERFORM set_config('test.order1', v_order_id::text, true);
  PERFORM set_config('test.offer_bonus', v_offer_bonus::text, true);
  PERFORM set_config('test.offer_intro', v_offer_intro::text, true);
END $$;

-- Call credit_recharge twice for the same order -> credited once (200000 + 10000 = 210000)
SELECT public.credit_recharge('order_rzp_1', 'pay_rzp_1');
SELECT public.credit_recharge('order_rzp_1', 'pay_rzp_1');

SELECT is(
  (SELECT balance_paise FROM public.wallet_accounts WHERE customer_id = current_setting('test.cust1')::uuid),
  210000::bigint,
  'credit_recharge called twice credits wallet and bonus exactly once'
);

-- Second recharge hits usage_limit_per_customer=1 -> adds 200000 with 0 bonus (total 410000)
SELECT public.credit_recharge('order_rzp_2', 'pay_rzp_2');
SELECT is(
  (SELECT balance_paise FROM public.wallet_accounts WHERE customer_id = current_setting('test.cust1')::uuid),
  410000::bigint,
  'usage_limit_per_customer=1 blocks second recharge_bonus'
);

-- apply_delivery_charge applies intro_price capped at 2 units/day (net debit 18000 - 11800 = 6200 -> 403800)
SELECT public.apply_delivery_charge(current_setting('test.order1')::uuid);
SELECT is(
  (SELECT balance_paise FROM public.wallet_accounts WHERE customer_id = current_setting('test.cust1')::uuid),
  403800::bigint,
  'apply_delivery_charge debits gross and credits intro_price capped at 2 units'
);

-- Calling apply_delivery_charge again does not double-charge
SELECT public.apply_delivery_charge(current_setting('test.order1')::uuid);
SELECT is(
  (SELECT balance_paise FROM public.wallet_accounts WHERE customer_id = current_setting('test.cust1')::uuid),
  403800::bigint,
  'apply_delivery_charge is idempotent'
);

-- Cust2 sharing address_key with Cust1 is ineligible for intro_price
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('test.cust2'), 'role', 'authenticated', 'app_metadata', json_build_object('role', 'consumer'))::text, true);
SELECT is(
  (public.preview_subscription_offer(current_setting('test.prod')::uuid, 1)->>'eligible')::boolean,
  false,
  'intro_price rejects second account sharing normalized address_key'
);

SELECT * FROM finish();
ROLLBACK;
