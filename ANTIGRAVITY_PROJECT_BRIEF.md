# ANTIGRAVITY_PROJECT_BRIEF.md — Worli Dairy

Instructions for the AI coding agent. Implement the full project from this document. Do not ask architectural questions; where unspecified, choose the simplest maintainable option and record it in the README under "Assumptions".

---

## 1. Objective

Daily milk-subscription platform with 3 roles (Consumer, Rider, Admin) on **one Supabase backend**. Dummy data only. Target cost: ₹0.

**Hero demo (must work end to end):** Consumer skips tomorrow (before cutoff) → stop disappears from Rider's route preview → Admin demand sheet drops the quantity. Then: wallet recharge via Razorpay test mode with an offer bonus applied.

**Working rules for the agent**
- Make small, meaningful commits (conventional commits) at the end of every phase in §17. Never a single final commit.
- Business rules live in Postgres RPC / Edge Functions. The client never computes anything authoritative (prices, offers, streaks, cutoff, lockout).
- Cut scope on purpose (§3). Do not remove any Mandatory item.
- Record every place AI was used (README "AI usage").

---

## 2. Stack (fixed)

| Concern | Choice |
|---|---|
| App | Expo SDK (latest stable) + React Native + TypeScript (strict), Expo Router |
| Web (admin, optional consumer/rider) | Expo Web static export → Vercel Hobby |
| Backend | Supabase: Postgres, Auth, Edge Functions (Deno), RPC (plpgsql), pg_cron |
| Client state | Zustand (session, UI, offline-queue status) |
| Server state | TanStack Query (polling 10 s for live screens; no Realtime required) |
| Validation | Zod (forms, RPC inputs/outputs at the service boundary) |
| Offline | expo-sqlite (outbox + cached route), @react-native-community/netinfo |
| Payments | Razorpay **test mode**; `react-native-razorpay` on Android (needs EAS dev/preview build, not Expo Go); Razorpay Checkout.js on web |
| Builds | EAS Build → Android APK (`preview` profile, `distribution: internal`) |
| Tests | Jest (pure TS domain helpers), pgTAP via `supabase test db` (RPC rules) |

No Redis, no extra queues, no paid APIs, no custom domains. Money = integer **paise** everywhere. Phones stored as `+91XXXXXXXXXX`.

---

## 3. Scope

**Mandatory (all of the original assignment's must-haves):**
Consumer: mock-OTP login, catalogue, create subscription (daily / alternate / weekdays + start date), change qty, skip tomorrow, vacation pause, one-time add-on, wallet + ledger + Razorpay recharge + low-balance warning, delivery calendar, delivery instructions, 2 offers, streak + milestone rewards.
Rider: login, ordered route, load summary, Google Maps deep link, Delivered / Not delivered (+reasons), GPS+timestamp proof, offline queue with idempotent sync, server-enforced 7 AM lockout.
Admin: products, customers (+manual wallet credit/debit with required reason), tomorrow's demand (locked after cutoff), riders + route assignment, live today status, settings (cutoff, lockout), offer CRUD/schedule/disable, offer usage + total discount.

**Deferred (document in README; do not build):** monthly statement, complaints/photos/refunds, empty bottles, push notifications (in-app notification list only), cash collection, leaderboard, stop reordering (stops ordered by admin-set `route_seq`), referral, scratch cards, Silver/Gold, reports, CSV export, `prepaid_free_days` offer type, delivery photo proof (GPS+timestamp only), iOS build.

---

## 4. Architecture

### 4.1 Layering (strict)
`screen (app/) → feature hook (TanStack Query) → service → repository → supabase client`
- Screens/components: rendering + local UI state only. No business logic, no `supabase` imports.
- Repositories: the only files importing the Supabase client; call RPCs / Edge Functions; parse with Zod.
- Services: orchestration, mapping, error normalisation.
- `src/shared/domain/*`: pure TS (cutoff, lockout, money, offer preview) used for **UI hints only**; SQL is authoritative. Shared JSON test vectors in `test-vectors/` are consumed by both Jest and pgTAP to prevent drift.

### 4.2 Folder structure
```
app/                         # Expo Router (routes only, thin)
  (auth)/login.tsx
  (consumer)/_layout.tsx  index|subscriptions|wallet|calendar|offers|profile
  (rider)/_layout.tsx     index(route)|load|stop/[id]|sync
  (admin)/_layout.tsx     (web sidebar layout) dashboard|products|customers|demand|riders|routes|offers|settings
src/
  features/{auth,catalog,subscriptions,wallet,deliveries,rider,routes,offers,gamification,admin}/
    components/ hooks/ services/ repositories/ schemas/ types.ts
  shared/{ui,domain,lib(supabase,time,money),state,types}/
  offline/                   # sqlite.ts, outbox.ts, syncEngine.ts, timeAnchor.ts
modules/monotonic-clock/     # tiny local Expo module (Android SystemClock.elapsedRealtime)
supabase/{migrations,functions,tests,seed.sql,config.toml}
scripts/seed.ts              # creates auth users + seeds via service role
test-vectors/  .env.example  README.md  eas.json  vercel.json
```

### 4.3 Roles & navigation
- Role comes from `profiles.role` (mirrored to JWT `app_metadata.role`). After login, redirect to `(consumer)`, `(rider)` or `(admin)`; each group's `_layout` guards the role and redirects otherwise.
- Admin: responsive sidebar layout on web (≥768 px), drawer on small screens.
- Rider UI: dark theme, large (≥56 px) bottom-anchored buttons, one-handed use, minimal text.
- Rider offline queue requires native SQLite → **Android is the supported rider platform**; expo-sqlite on web is experimental (verify). Consumer works on Android + web. Admin works on web (and Android).

---

## 5. Time & cutoff rules (all IST, server-authoritative)

- Timezone constant `Asia/Kolkata` (no DST). Never use device timezone. SQL: `now() at time zone 'Asia/Kolkata'`. TS: fixed `+05:30` helpers.
- `app_settings`: `order_cutoff_time='20:00'`, `rider_lockout_time='07:00'`, `sync_grace_minutes=180`, `anchor_max_age_minutes=360`, `low_balance_days=2`, milestone config, offer caps.
- `earliest_editable_date(now)` = `today_ist + 1` if `now_ist.time < cutoff` else `today_ist + 2`. (At 00:30 IST "today" is already locked; same formula holds.)
- Every subscription mutation RPC (skip, pause, qty change, add-on, create, cancel) uses it, clamps the request to that date, and **returns `applied_from`** plus `was_clamped`. UI must show a clear banner: *"Order cut-off (8:00 PM) has passed. This change starts from {date}."* Cutoff text uses the configured time, never hardcoded.
- Quantity change: `subscriptions.next_quantity` + `next_quantity_from`; effective qty for date d = `next_quantity` if `next_quantity_from <= d` else `quantity`.
- **Single source of truth:** SQL function `effective_orders(date)` computes each customer's items for a date from subscriptions + `subscription_exceptions` (skip / pause / addon) + product prices. It feeds (a) demand sheet, (b) rider route preview, (c) lock materialisation, (d) consumer calendar. Skip = removes subscription items for that customer-day (add-ons remain). Pause = skip over a date range. A customer with no items that day has no stop.
- **Locking:** `lock_day(date)` (idempotent) materialises `orders`, `order_items` (price snapshot), `route_stops` (address + instructions snapshot, from `profiles.route_id/route_seq`) and inserts `day_locks`. Runs via pg_cron every minute when `now ≥ cutoff of previous day` and also lazily from any RPC reading that date. After lock, demand reads from `order_items` and never changes; later exceptions only affect later dates. Changing the cutoff setting only affects unlocked dates.
- Before lock: demand/route preview for tomorrow are live from `effective_orders`; response includes `is_locked`.

### Rider lockout
- `lockout_at(date) = date + rider_lockout_time (IST)`.
- At/after lockout, any order still `scheduled` is shown as `not_delivered` with reason `missed_delivery_window`, never charged. Done by `enforce_lockout(date)` (pg_cron every minute + lazily on rider/admin reads); idempotent.
- `finalize_day(date)` runs at `lockout_at + sync_grace_minutes`: final streak updates + milestone rewards (§10). Until then a verifiable late-synced delivery may convert a `missed_delivery_window` order to `delivered` (§8).
- Order state machine: `scheduled → delivered` (terminal) | `scheduled → not_delivered`; `not_delivered → delivered` only via a verified pre-lockout event before finalisation.

---

## 6. Data model (Postgres)

Conventions: `uuid` PKs (`gen_random_uuid()`), `timestamptz`, money `bigint` paise, enums via CHECK. All tables RLS-enabled.

| Table | Key columns | Constraints / indexes |
|---|---|---|
| `profiles` | id (= auth.users.id), role (consumer/rider/admin), phone, name, address_line, lat, lng, delivery_instructions, route_id→routes, route_seq, address_key (normalised address hash), device_id, created_at | unique(phone); idx(route_id, route_seq); idx(address_key) |
| `products` | id, name, category (milk/dairy), unit_label, price_paise, is_active | idx(is_active) |
| `subscriptions` | id, customer_id, product_id, quantity, frequency (daily/alternate/weekdays), weekdays smallint[], start_date, next_quantity, next_quantity_from, status (active/cancelled), created_at | idx(customer_id); unique(customer_id, product_id) where status='active' |
| `subscription_exceptions` | id, customer_id, kind (skip/pause/addon), date_from, date_to, product_id, quantity, created_at | CHECK(date_to>=date_from); idx(customer_id, date_from, date_to) |
| `orders` | id, customer_id, delivery_date, route_id, status (scheduled/delivered/not_delivered), failure_reason, gross_paise, discount_paise, accepted_event_time, verification (online/anchored), locked_at | **unique(customer_id, delivery_date)**; idx(delivery_date, route_id, status) |
| `order_items` | id, order_id, product_id, quantity, unit_price_paise, source (subscription/addon) | idx(order_id) |
| `routes` | id, name, rider_id→profiles, is_active | unique(name) |
| `route_stops` | id, route_id, delivery_date, order_id, seq, address_snapshot, lat, lng, instructions_snapshot | **unique(order_id)**; idx(route_id, delivery_date, seq) |
| `wallet_accounts` | customer_id PK, balance_paise (may go negative, see §9) | — |
| `wallet_transactions` | id, customer_id, type (recharge/recharge_bonus/delivery_debit/offer_discount/manual_credit/manual_debit/milestone_reward), amount_paise (signed), balance_after_paise, ref_type, ref_id, reason, idempotency_key, created_by, created_at | **unique(idempotency_key)**; idx(customer_id, created_at desc) |
| `recharge_payments` | id, customer_id, amount_paise, razorpay_order_id, razorpay_payment_id, status (created/paid/failed), bonus_paise, offer_id, created_at, paid_at | **unique(razorpay_order_id)**; **unique(razorpay_payment_id)** where not null |
| `offers` | id, name, type (intro_price/recharge_bonus), config jsonb, eligibility jsonb, starts_at, ends_at, is_active, usage_limit_per_customer | — |
| `offer_redemptions` | id, offer_id, customer_id, ref_type (enrollment/order/recharge), ref_id, discount_paise, created_at | **unique(offer_id, ref_type, ref_id)**; idx(offer_id, customer_id) |
| `streaks` | customer_id PK, current_streak, longest_streak, last_counted_date | — |
| `milestone_rewards` | id, customer_id, milestone (7/30/90), reward_paise, created_at | **unique(customer_id, milestone)** |
| `rider_actions` | id (= client event UUID, PK), rider_id, order_id, action (delivered/not_delivered), reason, lat, lng, accuracy_m, anchor_id, elapsed_ms, est_event_time, client_created_at, received_at, verification, result (applied/duplicate/rejected), result_code | idx(order_id); idx(rider_id, received_at) |
| `app_settings` | key PK, value jsonb | — |
| *added (small)* `day_locks` | delivery_date PK, locked_at, finalized_at | — |
| *added* `time_anchors` | id, rider_id, server_time, created_at | idx(rider_id, created_at desc) |
| *added* `notifications` | id, user_id, title, body, read_at, created_at | idx(user_id, created_at desc) |

### RLS (summary)
- Helper `auth_role()` / `is_admin()` (SECURITY DEFINER, stable).
- Consumer: select own `profiles` (update only name/address/instructions via RPC), own subscriptions/exceptions/orders/order_items/wallet rows/streaks/rewards/notifications; select active `products`, active `offers`.
- Rider: select orders/order_items/route_stops/profiles(address fields) only for routes where `routes.rider_id = auth.uid()`; own `rider_actions`, `time_anchors`.
- Admin: full select; writes through RPC or policies on products/offers/routes/settings.
- **No direct INSERT/UPDATE/DELETE** on wallet, orders, rider_actions, streaks, rewards, redemptions, recharge_payments for any client role. All writes via `SECURITY DEFINER` RPC with `set search_path = public`, which re-check `auth.uid()` and role.

---

## 7. Backend surface

**Edge Functions** (secrets only here; service role key never in app):

| Function | Purpose |
|---|---|
| `auth-mock-otp` | Input phone+otp. Reject unless otp == `MOCK_OTP` (`123456`) and phone exists in `profiles` or (consumer self-signup) create profile as consumer. Create/fetch auth user (email `{phone}@worli.test`, password = HMAC(phone, `AUTH_SECRET`)), sign in server-side, return session; client calls `setSession`. |
| `create-razorpay-order` | JWT consumer. Validate amount (min ₹100, max ₹10,000). Create Razorpay order (server key), insert `recharge_payments(created)`, return order id + public key id. |
| `verify-razorpay-payment` | Verify `HMAC_SHA256(order_id + "|" + payment_id, KEY_SECRET)` with constant-time compare; then `credit_recharge`. |
| `razorpay-webhook` | Verify `X-Razorpay-Signature` on raw body with `WEBHOOK_SECRET`; on `payment.captured`/`order.paid` call `credit_recharge`. Always 200 on duplicates. |

**RPCs** (plpgsql, transactional): `earliest_editable_date`, `effective_orders`, `lock_day`, `enforce_lockout`, `finalize_day`, `list_catalogue`, `create_subscription`, `update_subscription_qty`, `cancel_subscription`, `skip_day`, `pause_range`, `add_one_time_addon`, `get_calendar(month)`, `get_wallet_summary`, `preview_recharge(amount)`, `preview_subscription_offer(product, qty)`, `credit_recharge`, `get_home` (balance, streak, next milestone, next delivery, low-balance flag), `get_route(date)`, `get_route_preview(date)`, `get_load_summary(date)`, `issue_time_anchor`, `sync_rider_action`, `admin_get_demand(date)`, `admin_today_status`, `admin_wallet_adjust(customer, amount, reason)`, `admin_assign_route`, `admin_upsert_offer`, `admin_offer_stats`, `admin_update_settings`, `demo_reset_today` (admin-only; see §12).

---

## 8. Rider offline sync (key part of the test)

### Client
- `outbox` table (SQLite): `event_id TEXT PK (uuid v4), payload JSON, status (pending/synced/rejected), attempts, created_at`. Every Delivered / Not-delivered tap writes an outbox row first (generating the UUID **once**), updates local UI optimistically, then triggers sync.
- Route + load summary are cached in SQLite on shift start/every successful fetch; the route screen works fully offline.
- Sync engine: FIFO, sequential; triggers = NetInfo reconnect, app foreground, 30 s timer, manual "Sync now". Network errors → keep `pending` (exponential backoff, cap 60 s). Server `applied`/`duplicate` → `synced`. Server `rejected` → terminal, shown on the stop with the reason. Retrying the same `event_id` is always safe.
- **Time anchor:** on shift start and after every successful online RPC, call `issue_time_anchor()` → `{anchor_id, server_time}`; store with the device monotonic reading `mono_at_anchor`. Monotonic source = local module `monotonic-clock` (Android `SystemClock.elapsedRealtime()`, counts deep sleep, resets on reboot). Fallback `performance.now()` flagged weak (verify behaviour in sleep). At each action store `elapsed_ms = mono_now − mono_at_anchor`; if negative (reboot) set `null` (= unverifiable).
- Proof: Delivered requires GPS (`expo-location`, fix ≤ 2 min old, accuracy stored). Capture at tap time, offline-capable. If no fix, block Delivered with a clear message (Not delivered does not need GPS).

### Server `sync_rider_action(event_id, order_id, action, reason, lat, lng, accuracy_m, anchor_id, elapsed_ms, client_created_at)`
1. `INSERT rider_actions … ON CONFLICT (id) DO NOTHING`; if conflict → return stored result (`duplicate`).
2. Verify rider owns the order's route; order not already `delivered` (else `duplicate`, no charge).
3. `Not delivered`: allowed any time while order is `scheduled`; reason ∈ {customer_unavailable, gate_locked, address_not_found}. No wallet effect.
4. `Delivered`:
   - `received_at = now()`. If `received_at < lockout_at(delivery_date)` → accept (server clock authoritative), `verification='online'`.
   - Else need anchor proof: anchor exists, belongs to rider, `elapsed_ms` not null, `0 ≤ elapsed_ms ≤ anchor_max_age`, `est = anchor.server_time + elapsed_ms`, `est ≤ received_at + 60 s`, `est ≤ lockout_at`, `received_at ≤ lockout_at + sync_grace`. All true → accept, `verification='anchored'`, `accepted_event_time=est`. Otherwise reject: codes `LOCKED_OUT`, `UNVERIFIED_TIME`, `GRACE_EXPIRED`.
   - Also reject when `delivery_date` is not today or order locked-day finalised.
5. On accept: set order `delivered` (from `scheduled` or provisional `missed_delivery_window`), call `apply_delivery_charge(order_id)` (§9). Audit flags (not rejections): GPS > 300 m from customer, `late_synced`.
6. Return `{result, code, order_status, charged_paise}`.

**Honest limitation (put in README):** `elapsed_ms` is client-asserted; a rooted/modded client could lie within the anchor window. Mitigations: short anchor age cap, mandatory GPS, one delivery per order, audit flags, server-issued anchor. Phone wall-clock is never used for any decision (stored only as `client_created_at` for audit).

---

## 9. Wallet & payments

- Wallet mutation only through one SQL helper `wallet_apply(customer, type, amount, key, ref, reason)`: `SELECT … FOR UPDATE` on `wallet_accounts`; `INSERT wallet_transactions … ON CONFLICT (idempotency_key) DO NOTHING`; if nothing inserted → return existing (no balance change); else update balance and store `balance_after`.
- Idempotency keys: `delivery:{order_id}`, `offer:{order_id}:{offer_id}`, `recharge:{razorpay_payment_id}`, `bonus:{razorpay_payment_id}`, `milestone:{customer}:{n}`, `manual:{uuid}`.
- `apply_delivery_charge(order)`: debit gross (`delivery_debit`), plus a separate positive `offer_discount` line per applied offer so statements show each saving. Charged only when order becomes `delivered`; never for `not_delivered`. Balance may go negative (customer still served; day counts as *failed payment* for streak purposes, §10). Documented assumption.
- `credit_recharge(razorpay_order_id, payment_id)`: lock `recharge_payments` row; if `status='paid'` return (no-op); verify amount; mark paid; `wallet_apply(recharge)`; compute and apply `recharge_bonus` offer (server-side) + redemption row. Called by both verify endpoint and webhook; whichever arrives second is a no-op.
- `get_wallet_summary`: balance, list of ledger lines, `days_covered` = how many of the next scheduled delivery days the balance covers (using effective schedule incl. pauses); `low_balance = days_covered < low_balance_days (2)` → red banner with "Recharge" CTA.
- Admin adjust: `admin_wallet_adjust` requires non-empty `reason` (≥5 chars), stored in `reason` and `created_by`.
- Razorpay: test keys only; `KEY_SECRET` and `WEBHOOK_SECRET` only as Edge Function secrets. Webhook URL = deployed `razorpay-webhook` function URL. Reviewers use Razorpay's published test cards/UPI IDs (list in README; verify current values on Razorpay docs).

---

## 10. Offers & gamification (server-calculated)

### Offers
| Type | config | Behaviour |
|---|---|---|
| `intro_price` | `{category:'milk', unit_price_paise:100, days:7, max_units_per_day:2}` | New subscriber's first 7 **delivered** days: eligible milk lines priced ₹1/unit (capped units). Applied at delivery as `offer_discount` ledger lines. Enrollment row (`ref_type='enrollment'`) on first eligible delivery; daily rows `ref_type='order'`. |
| `recharge_bonus` | `{min_recharge_paise:200000, bonus_paise:10000}` | Recharge ≥ ₹2,000 earns ₹100 `recharge_bonus` credit. |

- Eligibility fields: `new_subscribers_only`, `min_recharge_paise`. Active = `is_active` and now within `starts_at..ends_at`.
- Usage limit per customer = count of enrollments (intro) or recharges (bonus); enforced in SQL under row lock; the same offer + ref cannot be redeemed twice (unique).
- **Show saving before payment:** `preview_recharge(amount)` → `{bonus_paise, offer_name}` shown on recharge screen; `preview_subscription_offer` shown on subscribe-confirm. Savings appear as ledger lines.
- Admin: CRUD, schedule (start/end), toggle off; `admin_offer_stats` → redemptions, distinct customers, total discount per offer.

### Streaks & milestones
- Streak = consecutive **scheduled delivery days** (so alternate-day / weekday plans are fair) that ended `delivered` with non-negative wallet balance after the debit. Computed in `finalize_day`, never by the client.
- Day outcomes: `delivered & paid` → +1. **Vacation pause → streak preserved, no increment.** Customer `skip` → resets to 0 (not a successful delivery). `not_delivered` → resets, except `missed_delivery_window` (rider-side fault) → neutral. Failed payment (balance < 0 after debit) → resets.
- Milestones 7 / 30 / 90: wallet credit ₹20 / ₹100 / ₹300 (configurable in `app_settings`), via `wallet_apply` key `milestone:{customer}:{n}` + unique `milestone_rewards` → cannot repeat. In-app notification created.
- Home screen shows streak, longest, next milestone and progress.

---

## 11. Feature acceptance criteria

**Consumer**
- C1 Login with any seeded phone + OTP `123456`; wrong OTP rejected. New phone self-registers as consumer.
- C2 Catalogue lists ≥6 active products with unit and ₹ price.
- C3 Create subscription (product, qty, frequency, start date). Start date ≥ `earliest_editable_date`.
- C4 Skip tomorrow / pause range / change qty / add-on: after cutoff the banner states the applied date (§5). Server clamps even if client lies.
- C5 Wallet: balance, ledger with deduction, credit, offer lines; low-balance banner; Razorpay UPI + card test recharge credits exactly once.
- C6 Calendar: month grid, each day Delivered / Skipped / Not delivered / Scheduled / Paused.
- C7 Delivery instructions editable; snapshot used for next locked day.
- C8 Offers screen + home streak card + milestone badges; in-app notification when an order is delivered/failed.

**Rider**
- R1 Login → today's route as ordered stops (address, items×qty, instructions, status).
- R2 Load summary: total units per product for today.
- R3 "Navigate" opens `https://www.google.com/maps/dir/?api=1&destination={lat},{lng}`.
- R4 Delivered (GPS proof) / Not delivered (3 reasons) in ≤2 taps; works in airplane mode, syncs later, no duplicates.
- R5 After lockout the UI blocks Delivered; server rejects regardless of phone clock (test by changing device time).
- R6 Sync screen shows pending / synced / rejected counts and per-event reason.

**Admin**
- A1 Products add/edit/price/active toggle. A2 Customers list with subscription summary + wallet balance + adjust (reason required). A3 Demand sheet for tomorrow with Locked/Live badge, immutable after lock. A4 Create riders (via RPC/Edge call with service role), assign customers to a rider's route with sequence. A5 Today's status per route: delivered / pending / not-delivered, polling 10 s. A6 Settings: cutoff + lockout editable with validation. A7 Offers CRUD + stats. A8 Dashboard top metric (§13 Q6) + route table.

**Cross-cutting**
- X1 Hero demo works. X2 Double-tapping Delivered or replaying the same sync batch changes the wallet once. X3 Replaying Razorpay verify + webhook credits once. X4 Skipped/not-delivered orders are never charged.

---

## 12. Seed data (`scripts/seed.ts` + `supabase/seed.sql`, idempotent)

- 8 products (e.g. Cow Milk 500 ml ₹60, Cow Milk 1 L ₹115, Buffalo Milk 500 ml ₹70, Curd 400 g ₹45, Paneer 200 g ₹90, Ghee 500 ml ₹350, Butter 100 g ₹60, Toned Milk 500 ml ₹30).
- 20 consumers `+919000000001…20` (Bengaluru/Worli-style fake addresses with lat/lng, mixed frequencies, wallet balances; two low-balance), 1 extra new consumer `+919000000099` (no subscription, wallet ₹0). 2 riders `+919100000001/2` with routes of ~10 customers each. 1 admin `+919200000001`. All OTP `123456`.
- 7 days of delivery history (delivered, some skipped, a few not delivered) with matching orders, ledger lines, streaks (consumer #1 has a running streak that already passed 7 with its reward credited).
- Both offers seeded active. Settings seeded.
- **Reviewer-friendliness:** rider tasks are only open 5–7 AM IST by default. Provide admin action `demo_reset_today` (re-creates today's open route/orders, clears today's rider actions) and README note: *"To test outside 5–7 AM, set Rider lockout to 23:59 and Order cutoff to 23:59 in Admin → Settings, then press Reset demo."*

---

## 13. Business answers (≤150 words each; copy into README)

1. **Skip at 8:05 PM.** The app tells the customer tomorrow's order is locked (the dairy has already procured and packed) and offers to skip the day after tomorrow instead, showing the exact date. The server enforces this: it rejects or clamps to `earliest_editable_date`, never silently changes locked demand, and returns `applied_from`. The customer is told they will be charged for tomorrow if it is delivered. Reason: honouring late skips would create wastage or silent revenue loss and make the demand sheet unreliable.
2. **Not delivered.** Wallet: no debit; any offer use is not consumed and streak effect follows §10 (rider-side `missed_delivery_window` is neutral). Unsold milk: the unit returns to the hub; it appears in the day's not-delivered count so admin can redirect it (same-day sale, donation) and track wastage. Notification: the customer gets an in-app message with the reason and "you were not charged". Admin sees it live; repeated reasons (gate locked) prompt an instruction update.
3. **Offline 6:55, sync 7:20.** The phone's clock is ignored. The rider app holds a server-issued time anchor plus a monotonic elapsed-time reading. The event carries `anchor_id` and `elapsed_ms`; the server computes `anchor.server_time + elapsed_ms`, requires it to be ≤ received time, ≤ 7:00, within anchor age and the sync grace window, with GPS proof and a unique event UUID. Verified → accepted and charged once. Unverifiable (reboot, no anchor) or post-lockout → rejected. Limitation: elapsed time is client-asserted, so GPS, anchor age caps and audit flags backstop it.
4. **Better demand forecast.** Start from locked subscription quantities, then adjust: expected new sign-ups starting tomorrow (trial conversions), vacation pauses already known, and add-on history; use same-weekday history of actual delivered versus scheduled to apply a failure-rate haircut; apply festival/holiday multipliers (e.g., paneer, curd, ghee spikes) from past years; weather and local events as later factors. Procure forecast plus a small buffer for products with low spoilage cost and none for milk.
5. **Wastage.** The 8 PM cutoff with live skip/pause that removes quantity from the demand sheet. It aligns procurement with confirmed demand, and the locked, immutable sheet stops late changes from stranding packed milk. Supporting: low-balance warnings reduce failed charges, and not-delivered counts expose leakage.
6. **Top admin metric.** Today's delivery completion rate: delivered ÷ scheduled, live, per route beneath it. It captures revenue realised, milk wasted (undelivered units), customer experience and rider performance in one number, and is actionable before 7 AM.
7. **Retention and abuse.** The delivery streak with milestone credits keeps customers subscribed because breaking it has a visible cost, while intro pricing brings them in. Abuse controls: rewards need delivered and paid orders (cost to earn), pauses neutral but skips reset, unique milestone key, one intro enrollment per phone and per normalised address and device id, unit cap on ₹1 pricing, rewards as non-withdrawable wallet credit, and server-only calculation with per-customer limits under row locks.
8. **Cut / next.** Cut: statements, complaints with photos and refunds, bottle tracking, push, cash collection, leaderboard, reordering, referrals, scratch cards, levels, reports/CSV, photo proof. Next week: complaints with refund-to-wallet, push notifications, forecast model with festival calendar, rider stop reordering and route optimisation, reports (revenue, not-delivered rate), native monotonic hardening and device attestation for offline proof.

---

## 14. Tests

- **Jest** (`src/shared/domain`): `cutoff` (19:59:59→+1, 20:00:00→+2, 00:30 edge, configurable cutoff, device TZ ignored), `lockout` (06:59:59 ok, 07:00:00 blocked, time-anchor estimate), money, offer preview.
- **pgTAP** (`supabase/tests`): wallet deduction exactly once under repeated `sync_rider_action` with the same event id and with different event ids for the same order; no debit on `not_delivered`; offline accept (6:55 est, 7:20 receive) and reject (unverifiable, after grace); `credit_recharge` called twice; usage-limit enforcement; duplicate milestone prevented; pause preserves streak, skip resets; `lock_day` freezes demand; skip removes stop and demand.
- Provide `npm test` and `npm run test:db`; document both. CI optional (GitHub Actions free).

---

## 15. Deployment, env, free tier

**Env (`.env.example`)** — App: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_RAZORPAY_KEY_ID`. Edge secrets: `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `MOCK_OTP`, `AUTH_SECRET`. Never commit secrets.

**Deploy:** `supabase db push` + `supabase functions deploy` + `npm run seed`; admin web `npx expo export -p web` → Vercel; APK `eas build -p android --profile preview` (use `expo-dev-client`/native modules, so Expo Go is not supported). Keep links and logins alive 14 days after submission.

**Free-tier items to state in README and verify at build time (limits change):**
- Supabase free: ~500 MB DB, ~1 GB storage, ~5 GB egress, ~500K Edge invocations/month, free projects **pause after ~1 week of inactivity** → open the project / hit the API before submission and during the 14-day window (a keep-alive ping via GitHub Actions cron is acceptable). pg_cron availability on the free plan: verify.
- Polling at 10 s is cheap but counts toward API limits; cap polling to visible screens.
- Vercel Hobby is for non-commercial use; fine for an assessment.
- EAS free builds are queued and monthly-limited; plan builds.
- Razorpay test mode: no real money; some UPI test flows behave differently on web vs Android — verify.
- Mock OTP is public by design for the assessment; not production-safe.

---

## 16. README outline (single README.md)

Overview + hero demo steps · Credentials table (Consumer-active `+919000000001`, Consumer-new `+919000000099`, Rider `+919100000001`, Admin `+919200000001`; OTP `123456`) · Links (APK, admin URL, repo) · Setup & env · Architecture (diagram in text, layering, source-of-truth function) · Business rules (cutoff, lockout, offline anchor, wallet idempotency, offers, streak/vacation decision) · Assumptions · Free-tier limits & pausing risk · Tests · AI usage · What was cut · §13 answers · Demo recording note.

---

## 17. Build order (one or more commits per phase)

1. Repo, Expo Router skeleton, lint/TS strict, Supabase project, migrations for schema + RLS + settings.
2. `auth-mock-otp`, role-based navigation, seed script.
3. SQL time/cutoff helpers, `effective_orders`, `lock_day`, demand + route preview (+ tests).
4. Catalogue, subscriptions, skip/pause/qty/add-on with `applied_from` banners, calendar.
5. Wallet ledger helper, Razorpay Edge Functions, recharge UI, low-balance warning (+ tests).
6. Rider route, load summary, Maps link, online delivered/not-delivered, `apply_delivery_charge`.
7. Lockout enforcement, time anchors, SQLite outbox, sync engine, monotonic module (+ tests).
8. Offers, redemptions, previews, admin offer CRUD/stats.
9. Streaks, milestones, `finalize_day`, home screen (+ tests).
10. Admin panel completion (products, customers, riders/routes, live status, settings, dashboard), `demo_reset_today`.
11. Deploy: Supabase, Vercel, EAS APK; full-seed run; verify X1–X4.
12. README, free-tier notes, answers, polish; record demo (consumer skip → rider route → admin demand → Razorpay recharge with offer).

---

## 18. Definition of done

All Mandatory criteria in §11 pass on the hosted stack; all four logins work; Jest + pgTAP pass; APK installs; admin URL loads; repo has a real history; README complete; no secrets in repo; deferred items listed honestly; limitations (§8, §15) disclosed.
