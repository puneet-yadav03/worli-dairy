-- 0003: Default application settings (all times IST)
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
