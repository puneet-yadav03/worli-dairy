-- 0002: Row Level Security (all writes on sensitive tables go via SECURITY DEFINER RPCs)

CREATE OR REPLACE FUNCTION public.auth_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid()),
    auth.jwt() -> 'app_metadata' ->> 'role'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.auth_role() = 'admin';
$$;

-- Enable RLS on every table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.route_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recharge_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offer_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.streaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.milestone_rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_anchors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rider_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.day_locks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- profiles: consumer own, rider sees profiles on own routes, admin sees all
CREATE POLICY profiles_select ON public.profiles
  FOR SELECT USING (
    id = auth.uid()
    OR public.is_admin()
    OR (
      public.auth_role() = 'rider'
      AND EXISTS (
        SELECT 1 FROM public.routes r
        WHERE r.id = profiles.route_id AND r.rider_id = auth.uid()
      )
    )
  );

-- routes: rider sees own routes, admin sees/writes all
CREATE POLICY routes_select ON public.routes
  FOR SELECT USING (
    public.is_admin() OR rider_id = auth.uid()
  );

CREATE POLICY routes_admin_write ON public.routes
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- products: authenticated sees active (admin sees/writes all)
CREATE POLICY products_select ON public.products
  FOR SELECT USING (is_active = true OR public.is_admin());

CREATE POLICY products_admin_write ON public.products
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- subscriptions: consumer own, admin all
CREATE POLICY subscriptions_select ON public.subscriptions
  FOR SELECT USING (customer_id = auth.uid() OR public.is_admin());

-- subscription_exceptions: consumer own, admin all
CREATE POLICY sub_exceptions_select ON public.subscription_exceptions
  FOR SELECT USING (customer_id = auth.uid() OR public.is_admin());

-- orders: consumer own, rider on own route, admin all
CREATE POLICY orders_select ON public.orders
  FOR SELECT USING (
    customer_id = auth.uid()
    OR public.is_admin()
    OR (
      public.auth_role() = 'rider'
      AND EXISTS (
        SELECT 1 FROM public.routes r
        WHERE r.id = orders.route_id AND r.rider_id = auth.uid()
      )
    )
  );

-- order_items: consumer own order, rider on own route, admin all
CREATE POLICY order_items_select ON public.order_items
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id
        AND (
          o.customer_id = auth.uid()
          OR (
            public.auth_role() = 'rider'
            AND EXISTS (
              SELECT 1 FROM public.routes r
              WHERE r.id = o.route_id AND r.rider_id = auth.uid()
            )
          )
        )
    )
  );

-- route_stops: rider on own route, admin all
CREATE POLICY route_stops_select ON public.route_stops
  FOR SELECT USING (
    public.is_admin()
    OR (
      public.auth_role() = 'rider'
      AND EXISTS (
        SELECT 1 FROM public.routes r
        WHERE r.id = route_stops.route_id AND r.rider_id = auth.uid()
      )
    )
  );

-- wallet_accounts & transactions: consumer own, admin all
CREATE POLICY wallet_accounts_select ON public.wallet_accounts
  FOR SELECT USING (customer_id = auth.uid() OR public.is_admin());

CREATE POLICY wallet_tx_select ON public.wallet_transactions
  FOR SELECT USING (customer_id = auth.uid() OR public.is_admin());

-- offers: authenticated sees active offers, admin sees/writes all
CREATE POLICY offers_select ON public.offers
  FOR SELECT USING (
    public.is_admin()
    OR (auth.uid() IS NOT NULL AND is_active = true)
  );

CREATE POLICY offers_admin_write ON public.offers
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- recharge_payments: consumer own, admin all
CREATE POLICY recharge_payments_select ON public.recharge_payments
  FOR SELECT USING (customer_id = auth.uid() OR public.is_admin());

-- offer_redemptions: consumer own, admin all
CREATE POLICY offer_redemptions_select ON public.offer_redemptions
  FOR SELECT USING (customer_id = auth.uid() OR public.is_admin());

-- streaks & milestone_rewards: consumer own, admin all
CREATE POLICY streaks_select ON public.streaks
  FOR SELECT USING (customer_id = auth.uid() OR public.is_admin());

CREATE POLICY milestone_rewards_select ON public.milestone_rewards
  FOR SELECT USING (customer_id = auth.uid() OR public.is_admin());

-- time_anchors & rider_actions: rider own, admin all
CREATE POLICY time_anchors_select ON public.time_anchors
  FOR SELECT USING (rider_id = auth.uid() OR public.is_admin());

CREATE POLICY rider_actions_select ON public.rider_actions
  FOR SELECT USING (rider_id = auth.uid() OR public.is_admin());

-- app_settings: readable by authenticated users, writable by admin
CREATE POLICY app_settings_select ON public.app_settings
  FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY app_settings_admin_write ON public.app_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- day_locks: readable by authenticated users
CREATE POLICY day_locks_select ON public.day_locks
  FOR SELECT USING (auth.uid() IS NOT NULL);

-- notifications: user own, admin all
CREATE POLICY notifications_select ON public.notifications
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());
