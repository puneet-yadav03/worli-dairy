-- 0001: Core Worli Dairy schema (money = bigint paise, timestamps = timestamptz)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('consumer', 'rider', 'admin')),
  phone text NOT NULL UNIQUE,
  name text NOT NULL,
  address_line text,
  lat double precision,
  lng double precision,
  delivery_instructions text,
  route_id uuid,
  route_seq integer,
  address_key text,
  device_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  rider_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_route_id_fkey
  FOREIGN KEY (route_id) REFERENCES public.routes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_route_seq ON public.profiles(route_id, route_seq);
CREATE INDEX IF NOT EXISTS idx_profiles_address_key ON public.profiles(address_key);

CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('milk', 'dairy')),
  unit_label text NOT NULL,
  price_paise bigint NOT NULL CHECK (price_paise > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_is_active ON public.products(is_active);

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  frequency text NOT NULL CHECK (frequency IN ('daily', 'alternate', 'weekdays')),
  weekdays smallint[] NOT NULL DEFAULT '{}',
  start_date date NOT NULL,
  next_quantity integer CHECK (next_quantity IS NULL OR next_quantity > 0),
  next_quantity_from date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_customer ON public.subscriptions(customer_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_subscriptions_active_customer_product
  ON public.subscriptions(customer_id, product_id)
  WHERE status = 'active';

CREATE TABLE IF NOT EXISTS public.subscription_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('skip', 'pause', 'addon')),
  date_from date NOT NULL,
  date_to date NOT NULL,
  product_id uuid REFERENCES public.products(id),
  quantity integer CHECK (quantity IS NULL OR quantity > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (date_to >= date_from),
  CHECK (
    (kind IN ('skip', 'pause') AND product_id IS NULL AND quantity IS NULL)
    OR (kind = 'addon' AND product_id IS NOT NULL AND quantity IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_sub_exceptions_customer_dates
  ON public.subscription_exceptions(customer_id, date_from, date_to);

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  delivery_date date NOT NULL,
  route_id uuid REFERENCES public.routes(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'delivered', 'not_delivered')),
  failure_reason text CHECK (
    failure_reason IS NULL
    OR failure_reason IN ('customer_unavailable', 'gate_locked', 'address_not_found', 'missed_delivery_window')
  ),
  gross_paise bigint NOT NULL DEFAULT 0 CHECK (gross_paise >= 0),
  discount_paise bigint NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  paid_in_full boolean,
  accepted_event_time timestamptz,
  verification text CHECK (verification IS NULL OR verification IN ('online', 'anchored')),
  locked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, delivery_date)
);

CREATE INDEX IF NOT EXISTS idx_orders_date_route_status
  ON public.orders(delivery_date, route_id, status);

CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price_paise bigint NOT NULL CHECK (unit_price_paise >= 0),
  source text NOT NULL CHECK (source IN ('subscription', 'addon'))
);

CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);

CREATE TABLE IF NOT EXISTS public.route_stops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id uuid NOT NULL REFERENCES public.routes(id) ON DELETE CASCADE,
  delivery_date date NOT NULL,
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  seq integer NOT NULL,
  address_snapshot text NOT NULL DEFAULT '',
  lat double precision,
  lng double precision,
  instructions_snapshot text
);

CREATE INDEX IF NOT EXISTS idx_route_stops_route_date_seq
  ON public.route_stops(route_id, delivery_date, seq);

CREATE TABLE IF NOT EXISTS public.wallet_accounts (
  customer_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  balance_paise bigint NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.wallet_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (
    type IN (
      'recharge',
      'recharge_bonus',
      'delivery_debit',
      'offer_discount',
      'manual_credit',
      'manual_debit',
      'milestone_reward'
    )
  ),
  amount_paise bigint NOT NULL,
  balance_after_paise bigint NOT NULL,
  ref_type text,
  ref_id uuid,
  reason text NOT NULL DEFAULT '',
  idempotency_key text NOT NULL UNIQUE,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wallet_tx_customer_created
  ON public.wallet_transactions(customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('intro_price', 'recharge_bonus')),
  config jsonb NOT NULL,
  eligibility jsonb NOT NULL DEFAULT '{}'::jsonb,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  usage_limit_per_customer integer NOT NULL DEFAULT 1 CHECK (usage_limit_per_customer > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.recharge_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  razorpay_order_id text NOT NULL UNIQUE,
  razorpay_payment_id text,
  status text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed')),
  bonus_paise bigint NOT NULL DEFAULT 0 CHECK (bonus_paise >= 0),
  offer_id uuid REFERENCES public.offers(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_recharge_payment_id
  ON public.recharge_payments(razorpay_payment_id)
  WHERE razorpay_payment_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.offer_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id uuid NOT NULL REFERENCES public.offers(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ref_type text NOT NULL CHECK (ref_type IN ('enrollment', 'order', 'recharge')),
  ref_id uuid NOT NULL,
  discount_paise bigint NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (offer_id, ref_type, ref_id)
);

CREATE INDEX IF NOT EXISTS idx_offer_redemptions_offer_customer
  ON public.offer_redemptions(offer_id, customer_id);

CREATE TABLE IF NOT EXISTS public.streaks (
  customer_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  current_streak integer NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
  longest_streak integer NOT NULL DEFAULT 0 CHECK (longest_streak >= 0),
  last_counted_date date
);

CREATE TABLE IF NOT EXISTS public.milestone_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  milestone integer NOT NULL CHECK (milestone IN (7, 30, 90)),
  reward_paise bigint NOT NULL CHECK (reward_paise > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, milestone)
);

CREATE TABLE IF NOT EXISTS public.time_anchors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rider_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  server_time timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_time_anchors_rider_created
  ON public.time_anchors(rider_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.rider_actions (
  id uuid PRIMARY KEY,
  rider_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('delivered', 'not_delivered')),
  reason text,
  lat double precision,
  lng double precision,
  accuracy_m double precision,
  anchor_id uuid REFERENCES public.time_anchors(id),
  elapsed_ms bigint,
  est_event_time timestamptz,
  client_created_at timestamptz,
  received_at timestamptz NOT NULL DEFAULT now(),
  verification text CHECK (verification IS NULL OR verification IN ('online', 'anchored')),
  result text NOT NULL CHECK (result IN ('applied', 'duplicate', 'rejected')),
  result_code text,
  audit_flags text[] NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_rider_actions_order ON public.rider_actions(order_id);
CREATE INDEX IF NOT EXISTS idx_rider_actions_rider_received ON public.rider_actions(rider_id, received_at);

CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS public.day_locks (
  delivery_date date PRIMARY KEY,
  locked_at timestamptz NOT NULL DEFAULT now(),
  finalized_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications(user_id, created_at DESC);
