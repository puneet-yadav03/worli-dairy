-- Idempotent reference seed for settings, products, and offers
-- Full user + 7-day history seeding runs via `npm run seed` (scripts/seed.ts) using Supabase Admin API.

INSERT INTO public.app_settings (key, value)
VALUES
  ('order_cutoff_time', '"20:00"'::jsonb),
  ('rider_lockout_time', '"07:00"'::jsonb),
  ('sync_grace_minutes', '180'::jsonb),
  ('anchor_max_age_minutes', '360'::jsonb),
  ('low_balance_days', '2'::jsonb),
  ('milestones', '{"7": 2000, "30": 10000, "90": 30000}'::jsonb),
  ('offer_caps', '{"intro_max_units_per_day": 2}'::jsonb)
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.products (id, name, category, unit_label, price_paise, is_active)
VALUES
  ('11111111-1111-4111-8111-000000000001', 'Cow Milk', 'milk', '500 ml', 6000, true),
  ('11111111-1111-4111-8111-000000000002', 'Cow Milk', 'milk', '1 L', 11500, true),
  ('11111111-1111-4111-8111-000000000003', 'Buffalo Milk', 'milk', '500 ml', 7000, true),
  ('11111111-1111-4111-8111-000000000004', 'Toned Milk', 'milk', '500 ml', 3000, true),
  ('11111111-1111-4111-8111-000000000005', 'Fresh Curd', 'dairy', '400 g', 4500, true),
  ('11111111-1111-4111-8111-000000000006', 'Malai Paneer', 'dairy', '200 g', 9000, true),
  ('11111111-1111-4111-8111-000000000007', 'A2 Bilona Ghee', 'dairy', '500 ml', 35000, true),
  ('11111111-1111-4111-8111-000000000008', 'Cultured Butter', 'dairy', '100 g', 6000, true)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  category = EXCLUDED.category,
  unit_label = EXCLUDED.unit_label,
  price_paise = EXCLUDED.price_paise,
  is_active = EXCLUDED.is_active;

INSERT INTO public.offers (id, name, type, config, eligibility, starts_at, ends_at, is_active, usage_limit_per_customer)
VALUES
  (
    '22222222-2222-4222-8222-000000000001',
    '₹1 Milk Intro Offer (7 Days)',
    'intro_price',
    '{"category":"milk","unit_price_paise":100,"days":7,"max_units_per_day":2}'::jsonb,
    '{"new_subscribers_only":true}'::jsonb,
    now() - interval '30 days',
    now() + interval '180 days',
    true,
    1
  ),
  (
    '22222222-2222-4222-8222-000000000002',
    '₹100 Bonus on ₹2,000+ Recharge',
    'recharge_bonus',
    '{"min_recharge_paise":200000,"bonus_paise":10000}'::jsonb,
    '{"min_recharge_paise":200000}'::jsonb,
    now() - interval '30 days',
    now() + interval '180 days',
    true,
    5
  )
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  config = EXCLUDED.config,
  eligibility = EXCLUDED.eligibility,
  starts_at = EXCLUDED.starts_at,
  ends_at = EXCLUDED.ends_at,
  is_active = EXCLUDED.is_active,
  usage_limit_per_customer = EXCLUDED.usage_limit_per_customer;
