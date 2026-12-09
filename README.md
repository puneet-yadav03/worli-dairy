# Worli Dairy

Daily milk-subscription platform built with **Expo (React Native + Web)** and a single **Supabase** backend serving three roles: **Consumer**, **Rider**, and **Admin**.

---

## Overview & Hero Demo Steps

**Hero Demo (End-to-End):**
1. **Consumer Skip Before Cut-off:** Log in as Consumer Active (`+919000000001`, OTP `123456`). On **Home** or **Plans**, tap **Skip Tomorrow**.
2. **Rider Route Preview Drops Stop:** Log in as Rider 1 (`+919100000001`, OTP `123456`) and switch to **Tomorrow Preview** — the skipped stop is absent.
3. **Admin Demand Sheet Drops Quantity:** Log in as Admin (`+919200000001`, OTP `123456`) and open **Demand** — tomorrow's product quantity drops automatically while showing **LIVE PREVIEW** (and locks permanently at cut-off).
4. **Razorpay Test Recharge + Bonus Offer:** Log back in as Consumer Active, open **Wallet**, select **₹2,000** (note the **+₹100 bonus** preview), complete payment in Razorpay Test Mode, and verify both `recharge` (+₹2,000) and `recharge_bonus` (+₹100) appear in the wallet ledger.

> **Testing outside 5–7 AM IST:** By default, Rider deliveries lock out at `07:00` IST. For anytime testing, sign in as Admin → **Settings**, set **Order Cutoff** to `23:59` and **Rider Lockout** to `23:59`, save, then open **Dashboard** and press **Reset Today’s Demo**.

---

## Test Credentials (Assessment Demo)

All accounts use Mock OTP **`123456`** (available via quick-fill chips on the login screen):

| Role | Phone | Notes |
|---|---|---|
| Consumer (Active) | `+919000000001` | Active Cow Milk subscription, 8-day streak (7-day ₹20 milestone credited) |
| Consumer (New) | `+919000000099` | ₹0 wallet, no active subscription (eligible for ₹1 Milk Intro Offer) |
| Rider 1 | `+919100000001` | Assigned to *Worli Sea Face Route* (10 stops) |
| Rider 2 | `+919100000002` | Assigned to *Lower Parel Route* (10 stops) |
| Admin | `+919200000001` | Full web/mobile Admin Console |

*Additional seeded consumers:* `+919000000002` through `+919000000020` (`#19` and `#20` have low wallet balances to trigger the low-balance warning banner). Any new `+91XXXXXXXXXX` phone with OTP `123456` self-registers as a Consumer.

---

## Links

- **Complete App & Admin Walkthrough Guide:** [docs/APP_WALKTHROUGH.md](docs/APP_WALKTHROUGH.md)
- **Android Preview APK (EAS Build Page):** https://expo.dev/accounts/puneetyadev/projects/worli-dairy/builds/2d6135da-badf-4453-9869-15df1fbb318f
- **Direct APK Download (EAS Artifact, expires 2026-12-23):** https://expo.dev/artifacts/eas/m7MF1HpE5szl1QVPRDNl0dMZ5SnFDPQmEgcDR9GqsgE.apk
- **Admin Web URL (Vercel):** https://worli-assignment.vercel.app
- **Repository:** https://github.com/puneet-yadav03/worli-dairy

---

## Setup & Environment

### 1. Environment Variables
Copy `.env.example` to `.env` and fill in your Supabase and Razorpay Test Mode keys:

```bash
cp .env.example .env
```

- **App (public client env):** `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_RAZORPAY_KEY_ID`
- **Edge Functions / Seed secrets (never bundled in client):** `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `MOCK_OTP` (`123456`), `AUTH_SECRET`

### 2. Backend Setup (Supabase)
```bash
npm install
npx supabase link --project-ref <YOUR_PROJECT_REF>
npx supabase db push
npx supabase secrets set \
  RAZORPAY_KEY_ID=rzp_test_... \
  RAZORPAY_KEY_SECRET=... \
  RAZORPAY_WEBHOOK_SECRET=... \
  MOCK_OTP=123456 \
  AUTH_SECRET=<random-secret>
npx supabase functions deploy auth-mock-otp
npx supabase functions deploy create-razorpay-order
npx supabase functions deploy verify-razorpay-payment
npx supabase functions deploy razorpay-webhook
npx supabase functions deploy admin-create-rider
npm run seed
```
Set your Razorpay Dashboard Test Mode Webhook URL to:
`https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/razorpay-webhook` (events: `payment.captured`, `order.paid`).

For Razorpay test payments, use Razorpay's official published test cards and UPI IDs (verify current values in Razorpay's Test Mode documentation, e.g. `success@razorpay` for UPI).

### 3. Running Locally & Building
```bash
npm run typecheck      # TypeScript strict check
npm run lint           # Expo ESLint
npm test               # Jest pure-TS domain vector tests
npm run test:db        # pgTAP SQL invariant tests (requires local Docker or linked DB)
npm run web            # Start Expo Web locally
npm run export:web     # Build static web bundle into dist/ for Vercel
eas build -p android --profile preview
```

---

## Architecture

### Strict Layering & Role Portals
```
app/ (Expo Router — explicit non-colliding role namespaces)
  ├─ /login          (Consumer | Rider | Admin Web portal tabs; defaults Admin on Web, Consumer on Mobile)
  ├─ /consumer/*     (Consumer App: Home, Plans, Wallet, Calendar, Offers, Profile)
  ├─ /rider/*        (Rider App: Route, Load, Stop Detail, Offline Sync)
  └─ /admin/*        (Admin Web Console: Dashboard, Demand, Products, Customers, Riders, Routes, Offers, Settings)
  └─▶ src/features/*/hooks/       (TanStack Query + 10s polling on visible screens)
        └─▶ src/features/*/services/    (Orchestration & mapping)
              └─▶ src/features/*/repositories/ (ONLY files importing supabase; Zod-parsed)
                    └─▶ Supabase RPCs (plpgsql SECURITY DEFINER) & Edge Functions (Deno)
```

### Single Source of Truth (`effective_orders`)
Postgres function `public.effective_orders(p_date)` computes each customer's scheduled items for any date from `subscriptions` (`daily`, `alternate`, `weekdays`, `next_quantity` + `next_quantity_from`) and `subscription_exceptions` (`skip`, `pause`, `addon`). It powers:
1. Admin tomorrow demand sheet (`admin_get_demand`)
2. Rider tomorrow route preview (`get_route_preview`)
3. Day locking materialisation (`lock_day` → `orders`, `order_items`, `route_stops`, `day_locks`)
4. Consumer delivery calendar (`get_calendar`) & wallet coverage (`get_wallet_summary`)

`src/shared/domain/*` contains pure TypeScript mirror helpers (`cutoff`, `lockout`, `offers`) used **only for UI hints**; both Jest and pgTAP validate against `test-vectors/*.json`.

---

## Business Rules

- **IST Timezone & Cutoff:** All server checks use `Asia/Kolkata` (`+05:30`). `earliest_editable_date(now)` returns `today + 1` before `order_cutoff_time` (`20:00`) and `today + 2` at/after cutoff. Mutations clamp to this date and return `{ applied_from, was_clamped, cutoff_time }`.
- **Day Locking:** `lock_day(date)` snapshots items, unit prices, addresses, and delivery instructions into `orders`, `order_items`, and `route_stops`. Runs via `pg_cron` (when available) and lazily on RPC reads.
- **Rider Lockout & Offline Time Anchor:** At/after `rider_lockout_time` (`07:00` IST), remaining `scheduled` orders become `not_delivered` (`missed_delivery_window`). While offline, the Rider app queues actions in SQLite (`outbox`) with a pre-issued server `time_anchors` ID and elapsed milliseconds from `modules/monotonic-clock` (Android `SystemClock.elapsedRealtime()`). `sync_rider_action` accepts pre-lockout anchored events within `sync_grace_minutes` (`180` min) and `anchor_max_age_minutes` (`360` min), and rejects `LOCKED_OUT`, `UNVERIFIED_TIME` (e.g. device reboot), or `GRACE_EXPIRED`.
- **Honest Limitation (§8):** `elapsed_ms` is client-asserted; a rooted/modded device could manipulate elapsed readings within an anchor window. Mitigations include short anchor age caps, mandatory GPS proof, single-delivery order constraints, audit flags (`gps_far_from_customer`, `late_synced`), and server-issued anchors. Phone wall-clock is never used for authorisation.
- **Wallet Idempotency:** All wallet balance changes pass through `wallet_apply` under row lock (`SELECT ... FOR UPDATE`) with unique `idempotency_key` (`delivery:{order_id}`, `offer:{order_id}:{offer_id}`, `recharge:{payment_id}`, `bonus:{payment_id}`, `milestone:{customer}:{n}`, `manual:{uuid}`). Wallet balance may go negative on delivery (customer is still served, but the day counts as a failed payment for streak calculation).
- **Offers:** `intro_price` (₹1/unit milk up to 2 units/day for 7 delivered days, enforced per phone, normalised `address_key`, and `device_id`) and `recharge_bonus` (₹100 bonus on ₹2,000+ recharge, usage-limited under lock).
- **Streaks & Milestones:** `finalize_day` increments streaks on `delivered` + non-negative post-debit balance, preserves streaks neutrally on vacation `pause` and `missed_delivery_window`, resets on customer `skip` / failed payment / customer-side `not_delivered`, and credits 7/30/90-day milestones (₹20 / ₹100 / ₹300) once.

---

## Assumptions

1. **ISO Weekdays:** `weekdays` arrays use ISO numbering `1..7` (`1 = Monday ... 7 = Sunday`), matching Postgres `EXTRACT(ISODOW FROM date)`.
2. **Offer Stacking:** At most one active `intro_price` and one active `recharge_bonus` apply per qualifying event (most valuable / latest active offer).
3. **Self-Registered Consumers:** New consumers start with `route_id = NULL` and can browse, subscribe, and recharge immediately; Admin assigns them to a route and `route_seq` in **Admin → Routes**.
4. **Lazy Scheduling Fallback:** Because `pg_cron` availability on Supabase free tier can vary, every read/action RPC lazily invokes `lock_day`, `enforce_lockout`, and `finalize_day` so correctness never depends solely on cron.
5. **Platform Storage Split:** `src/offline/sqlite` uses `expo-sqlite` on native Android (supported Rider platform) and a `localStorage` fallback on web so the Admin/Consumer web bundle runs cleanly without WASM COOP/COEP headers.
6. **Negative Balance Allowed:** Deliveries proceed even if a consumer's wallet goes negative, and the negative balance is settled on the next recharge while resetting the delivery streak.

---

## Free-Tier Limits & Operational Risks

- **Supabase Free Tier:** ~500 MB DB, ~1 GB storage, ~5 GB egress, ~500K Edge Function invocations/month. **Free projects pause after ~7 days of inactivity** — verify the project is awake before any review session (or use a lightweight scheduled keep-alive ping). Verify `pg_cron` extension availability in the hosted project's Extensions panel.
- **Polling:** Live Admin/Home/Route screens poll every `10 s` only while focused to conserve Edge/PostgREST quota.
- **Vercel Hobby:** Non-commercial static SPA hosting (`npx expo export -p web` → `dist/`).
- **EAS Build Free Tier:** Queued Android builds with monthly free limits; uses `expo-dev-client` / custom native module (`modules/monotonic-clock` + `react-native-razorpay`), so Expo Go is not supported.
- **Razorpay Test Mode:** No real money; UPI test behavior can differ between Razorpay Checkout.js (web) and `react-native-razorpay` (Android).
- **Mock OTP:** Public `123456` test OTP is strictly for this assessment and must be replaced with real SMS OTP before production.

---

## Tests

- **Jest (`npm test`):** Validates `src/shared/domain/{cutoff,lockout,offers}.ts` and `money.ts` against `test-vectors/*.json` (including TZ independence, 19:59:59 vs 20:00:00 IST, 00:30 IST, 06:59:59 vs 07:00:00 lockout, anchored offline timing, reboot rejection, and offer previews).
- **pgTAP (`npm run test:db`):** Four suites in `supabase/tests/`:
  - `01_cutoff_and_demand.sql` — `earliest_editable_date`, `skip_day` demand/stop removal, `lock_day` immutability.
  - `02_wallet_and_offers.sql` — `credit_recharge` idempotency, `recharge_bonus` usage limits, `intro_price` cap & `address_key` abuse control.
  - `03_rider_sync_and_lockout.sql` — duplicate event/order debit-once, `not_delivered` zero debit, anchored offline accept, `UNVERIFIED_TIME` reject.
  - `04_streaks_and_milestones.sql` — `finalize_day` pause preservation, skip reset, `missed_delivery_window` neutral, duplicate milestone prevention.

---

## What Was Cut (Deferred Scope)

Per project brief §3, the following were intentionally omitted:
- Monthly PDF/email statements, complaints with photos/refunds, empty bottle tracking, push notifications (in-app notification list used instead), cash collection, customer leaderboard, rider stop reordering, referrals, scratch cards, Silver/Gold tiers, CSV exports/reports, `prepaid_free_days` offer type, delivery photo proof (GPS+timestamp used), and iOS builds.

---

## Business Answers (§13)

1. **Skip at 8:05 PM.** The app tells the customer tomorrow's order is locked (the dairy has already procured and packed) and offers to skip the day after tomorrow instead, showing the exact date. The server enforces this: it clamps to `earliest_editable_date`, never silently changes locked demand, and returns `applied_from`. The customer is told they will be charged for tomorrow if it is delivered. Reason: honouring late skips creates wastage or silent revenue loss and makes the demand sheet unreliable.
2. **Not delivered.** Wallet: no debit; any offer use is not consumed and streak effect follows §10 (rider-side `missed_delivery_window` is neutral). Unsold milk: the unit returns to the hub; it appears in the day's not-delivered count so admin can redirect it (same-day sale, donation) and track wastage. Notification: the customer gets an in-app message with the reason and "you were not charged". Admin sees it live; repeated reasons (e.g. gate locked) prompt an instruction update.
3. **Offline 6:55, sync 7:20.** The phone's clock is ignored. The rider app holds a server-issued time anchor plus a monotonic elapsed-time reading. The event carries `anchor_id` and `elapsed_ms`; the server computes `anchor.server_time + elapsed_ms`, requires it to be ≤ received time, ≤ 7:00, within anchor age and the sync grace window, with GPS proof and a unique event UUID. Verified → accepted and charged once. Unverifiable (reboot, no anchor) or post-lockout → rejected. Limitation: elapsed time is client-asserted, so GPS, anchor age caps, and audit flags backstop it.
4. **Better demand forecast.** Start from locked subscription quantities, then adjust: expected new sign-ups starting tomorrow (trial conversions), vacation pauses already known, and add-on history; use same-weekday history of actual delivered versus scheduled to apply a failure-rate haircut; apply festival/holiday multipliers (e.g. paneer, curd, ghee spikes) from past years; weather and local events as later factors. Procure forecast plus a small buffer for products with low spoilage cost and none for milk.
5. **Wastage.** The 8 PM cutoff with live skip/pause removes quantity from the demand sheet. It aligns procurement with confirmed demand, and the locked, immutable sheet stops late changes from stranding packed milk. Supporting controls: low-balance warnings reduce failed charges, and not-delivered counts expose leakage.
6. **Top admin metric.** Today's delivery completion rate: delivered ÷ scheduled, live, per route beneath it. It captures revenue realised, milk wasted (undelivered units), customer experience, and rider performance in one number, and is actionable before 7 AM.
7. **Retention and abuse.** The delivery streak with milestone credits keeps customers subscribed because breaking it has a visible cost, while intro pricing brings them in. Abuse controls: rewards need delivered and paid orders, pauses are neutral while skips reset, unique milestone keys prevent repeats, intro enrollment is restricted per phone/normalised address/device ID with a 2-unit daily cap, rewards are non-withdrawable wallet credits, and all limits execute server-side under row locks.
8. **Cut / next.** Cut: statements, complaints/photos/refunds, bottle tracking, push, cash collection, leaderboard, reordering, referrals, scratch cards, levels, reports/CSV, photo proof. Next week: complaints with refund-to-wallet, push notifications, forecast model with festival calendar, rider stop reordering and route optimisation, revenue/not-delivered reports, native monotonic hardening, and device attestation for offline proof.

---

## AI Usage

- **Architecture, SQL migrations/RPCs, Edge Functions, TypeScript app screens, offline sync module, Jest & pgTAP tests, and documentation** were generated and verified with Antigravity AI coding assistance against `ANTIGRAVITY_PROJECT_BRIEF.md`.
- Every critical rule (`cutoff`, `lockout`, `wallet_apply`, `effective_orders`, `sync_rider_action`, `finalize_day`) was cross-checked with shared JSON test vectors and pgTAP assertions.
