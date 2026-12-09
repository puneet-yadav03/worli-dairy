# Worli Dairy — Complete App & Admin Panel Walkthrough Guide

Welcome to **Worli Dairy**, a daily milk-subscription and morning last-mile delivery platform powered by **Expo (Android + Web)** and a unified **Supabase** backend.

This guide documents **where to download the Android app and open the Admin Panel**, **all demo credentials**, **every feature across the Consumer App, Rider App, and Web Admin Console**, and **step-by-step walkthrough scenarios** you can follow end-to-end.

---

## 1. Quick Access Links & Setup

| Platform | Audience | Live Link / Artifact | Notes |
|---|---|---|---|
| **Android Mobile App (Preview APK)** | Consumers & Delivery Riders | **Expo Build Page:** https://expo.dev/accounts/puneetyadev/projects/worli-dairy/builds/2d6135da-badf-4453-9869-15df1fbb318f <br> **Direct APK Download:** https://expo.dev/artifacts/eas/m7MF1HpE5szl1QVPRDNl0dMZ5SnFDPQmEgcDR9GqsgE.apk | Android APK (`preview` profile, commit `8cb88b3`). Direct EAS artifact link is hosted by Expo until `2026-12-23`. |
| **Web Admin Panel** | Operations & Dispatch Admins | https://worli-assignment.vercel.app | Runs directly in any desktop or mobile browser (dedicated Admin Console). |
| **Source Repository** | Engineering & Reviewers | https://github.com/puneet-yadav03/worli-dairy | Full source, SQL migrations, Edge Functions, Jest & pgTAP test suites. |

### Installing the Android App (Consumers + Riders)
1. Open the **Expo Build Page** or tap the **Direct APK Download** link above on an Android phone.
2. Download the `.apk` installer (`com.worlidairy.app`).
3. If Android asks for permission, tap **Settings → Allow from this source** (*Install unknown apps*) and tap **Install**.
4. Open **Worli Dairy** on Android. You will see the **Consumer | Rider** portal toggle.

*(Need a fresh APK after `2026-12-23`? Run `npx eas-cli build -p android --profile preview` from the project root.)*

### Platform Separation Rules
- **Web Browser (`https://worli-assignment.vercel.app`)** is exclusively the **Admin Web Console**. If a Consumer or Rider account signs in on the web, they are shown a redirect notice to install the Android app.
- **Android Mobile App (`.apk`)** is dedicated to **Consumer** and **Rider** workflows. If an Admin account signs in on mobile, they are prompted to open the Web Admin Console.

---

## 2. Demo Login Accounts (Mock OTP: `123456`)

All pre-seeded accounts use Mock OTP **`123456`**, and the Login screen also provides **one-tap Quick-Fill account chips**:

| Role | Login Screen Portal | Phone Number | OTP | What Is Pre-Seeded |
|---|---|---|---|---|
| **Consumer (Active)** | Mobile → Consumer | `+919000000001` | `123456` | Active Cow Milk subscription, ₹ balance, 8-day streak (with 7-day ₹20 milestone credited) |
| **Consumer (New / ₹0)** | Mobile → Consumer | `+919000000099` | `123456` | ₹0 wallet, no active subscription (eligible for **₹1 Milk Intro Offer**) |
| **Rider 1** | Mobile → Rider | `+919100000001` | `123456` | Assigned to **Worli Sea Face Route** (10 stops) |
| **Rider 2** | Mobile → Rider | `+919100000002` | `123456` | Assigned to **Lower Parel Route** (10 stops) |
| **Operations Admin** | Web → Admin Console | `+919200000001` | `123456` | Full access to all 8 Admin Console modules |

- **Additional Demo Consumers:** `+919000000002` through `+919000000020` (`#19` and `#20` intentionally have low wallet balances so you can see low-balance warnings).
- **Self-Registration:** Any new `+91XXXXXXXXXX` mobile number with OTP `123456` automatically creates a new **Consumer** account (`route_id = NULL` until an Admin assigns it in **Routes**).

---

## 3. Architecture & Real-Time Flow

```mermaid
flowchart LR
  C["Consumer Mobile App<br/>(Android APK)"] -->|"Skips, Plans, Add-ons,<br/>Calendar, Profile"| SB[("Supabase Postgres<br/>+ SECURITY DEFINER RPCs")]
  C -->|"Top-up Orders &<br/>Webhook Credit"| RZP["Razorpay Test Mode<br/>+ Edge Functions"]
  RZP --> SB
  R["Rider Mobile App<br/>(Android APK + SQLite Outbox)"] -->|"Today Route, Crates,<br/>GPS Proof + Monotonic Anchor"| SB
  A["Admin Web Console<br/>(Vercel Web App)"] -->|"10s Live Poll: Dashboard,<br/>Demand Sheet, Routes, Settings"| SB
  SB -->|"effective_orders()<br/>Single Source of Truth"| A
  SB -->|"Tomorrow Preview &<br/>Locked Stops"| R
```

### Key Timing Rules (Evaluated in `Asia/Kolkata` IST)
- **Order Cut-off Time (Default `20:00` IST / `8:00 PM`):** Any subscription edit, skip, pause, or add-on before cut-off applies starting **tomorrow (`today + 1`)**. Mutations at/after cut-off are automatically clamped by the server to **day after tomorrow (`today + 2`)** and clearly notify the customer (`applied_from`, `was_clamped`).
- **Day Locking:** After cut-off, `lock_day` freezes next-day orders, unit prices, doorstep instructions, and route stop snapshots (`orders`, `order_items`, `route_stops`, `day_locks`) so packed dairy crates never mismatch.
- **Rider Lockout Window (Default `07:00` IST / `7:00 AM`):** Deliveries marked after lockout are rejected unless captured offline *before* lockout using a pre-issued server Time Anchor + Android hardware Monotonic Clock (`modules/monotonic-clock`) and synced within `sync_grace_minutes` (`180` mins).

> **Anytime Reviewer Testing Tip (Outside 5–7 AM IST):**
> By default, delivery marking locks after `07:00` IST. To test Rider deliveries at any hour of the day:
> 1. Log into the **Web Admin Panel** (`+919200000001`).
> 2. Open **Settings** → set **Order Cutoff** to `23:59` and **Rider Lockout** to `23:59` → click **Save Operational Settings**.
> 3. Open **Dashboard** → click **Reset Today’s Demo**. All stops are freshly re-created as `scheduled` and open for immediate testing.

---

## 4. Consumer Mobile App — Features & How to Use

Switch to the **Consumer** tab on the Android app and sign in (e.g., `+919000000001` / OTP `123456`). Bottom navigation provides 6 tabs: **Home**, **Plans**, **Wallet**, **Calendar**, **Offers**, and **Account**.

### 4.1 Home (`app/consumer/index.tsx`)
- **Header & Streak Badge:** Personalized greeting, active `Order cut-off` IST time, and live `🔥 <N>d streak` badge.
- **Low Wallet Balance Alert:** Appears automatically when your balance covers fewer than `low_balance_days` (default `2`) of scheduled deliveries, with a direct **Recharge** button.
- **Wallet Balance Hero Card:** Shows exact balance in `₹` (`formatPaise`), **days covered** pill, and a **Recharge Wallet** shortcut.
- **Next Delivery Card:** Displays date, status (`SCHEDULED`, `SKIPPED`, `PAUSED`, `NONE`), item pills with quantities, and a one-tap **Skip Tomorrow** button (showing whether tomorrow was skipped or clamped past cut-off).
- **Streak & Milestones Track:** Visual progress bar across 3 retention milestones: **7 days (`₹20`)**, **30 days (`₹100`)**, and **90 days (`₹300`)**. Once unlocked, milestone credits are deposited automatically into your wallet.
- **Notifications Feed:** In-app updates for deliveries, missed deliveries (*"you were not charged"*), milestone credits, and low balances, plus **Mark all read**.

### 4.2 Plans & Catalogue (`app/consumer/subscriptions.tsx`)
Organized cleanly into three segmented sub-views:

1. **My Plans**
   - Lists active subscriptions with price/unit, frequency (`DAILY` / `ALTERNATE` / `WEEKDAYS`), start date, and any pending next-day quantity updates.
   - Use **`-` / `+` QtyStepper** to adjust quantity (clamped to `earliest_editable_date` at/after cut-off).
   - Tap **Skip Tomorrow** for a quick skip or **Cancel Plan** to stop future deliveries.
   - Displays **Upcoming Skips, Pauses & Add-ons** at the bottom.

2. **Catalogue (1 / 2 / 3-Column Responsive Grid)**
   - Browse all active Milk & Dairy SKUs seeded in the store:
     - **Milk:** Cow Milk (`500 ml` ₹60, `1 L` ₹115), Buffalo Milk (`500 ml` ₹70), Toned Milk (`500 ml` ₹30)
     - **Dairy:** Fresh Curd (`400 g` ₹45), Malai Paneer (`200 g` ₹90), A2 Bilona Ghee (`500 ml` ₹350), Cultured Butter (`100 g` ₹60)
   - Tap **Subscribe** on any SKU to open the **Subscribe Modal**:
     - Automatic green banner if you qualify for **₹1 Milk Intro Offer**.
     - Choose **Daily Quantity**, **Frequency** (`Daily`, `Alternate Days`, or custom **Weekdays** `M–S`), and **Start Date** (`YYYY-MM-DD`).

3. **Skip & Pause**
   - **Skip Tomorrow:** Removes subscription milk for tomorrow (existing one-time add-ons remain).
   - **Vacation Pause (`From` → `To`):** Pause deliveries for travel dates while keeping your delivery streak intact (streak-neutral).
   - **One-Time Add-on:** Pick any SKU (e.g., Paneer or Curd), enter **Qty** and **Date**, and tap **Add One-Time Extra**.

### 4.3 Wallet & Passbook (`app/consumer/wallet.tsx`)
- **Available Balance & Days Covered:** Real-time prepaid balance; deliveries debit automatically upon rider confirmation (negative balance is allowed so morning milk is never blocked, though negative balance resets streaks).
- **Add Money (Razorpay Test Mode):**
  - Tap preset chips (**₹500**, **₹1,000**, **₹2,000**, **₹5,000**) or enter any amount between `₹100` and `₹10,000`.
  - Selecting **₹2,000+** dynamically shows a green **Recharge Bonus Applied (+₹100)** preview banner before payment.
  - Tap **Pay ₹... via Razorpay** → complete test payment in Razorpay Native Checkout (e.g., UPI `success@razorpay` or Razorpay Test Card).
  - Payment signature verification + webhook idempotently credit both the **recharge** and **bonus** entries.
- **Wallet Ledger:** Chronological audit trail showing credits (`recharge`, `recharge_bonus`, `milestone`, positive `manual` admin adjustments) and debits (`delivery`, `offer` discounts).

### 4.4 Delivery Calendar (`app/consumer/calendar.tsx`)
- Full monthly calendar with **Prev** / **Next** navigation and color-coded status dots:
  - **Delivered** (Green) · **Scheduled** (Blue) · **Skipped** (Slate) · **Paused** (Amber) · **Not Delivered** (Red) · **No Delivery** (Neutral)
- Tap any calendar day to inspect scheduled/delivered SKU items, quantities, and exact wallet charge.

### 4.5 Offers & Savings (`app/consumer/offers.tsx`)
- Shows all active campaigns, server-verified eligibility, and personal redemption progress bars:
  - **₹1 Milk Intro Offer (7 Days):** `₹1/unit` on up to `2` milk units/day for the first `7` delivered days (anti-abuse checks enforce 1 per phone, normalized `address_key`, and `device_id`).
  - **₹100 Bonus on ₹2,000+ Recharge:** Up to `5` uses per customer.

### 4.6 Account & Delivery (`app/consumer/profile.tsx`)
- Edit **Full Name**, **Delivery Address**, and **Delivery Instructions** (e.g., *"Leave in milk bag outside door, ring bell once"* — locked into tomorrow's route stop snapshot at cut-off) and **Sign Out**.

---

## 5. Rider Mobile App — Features & How to Use

Switch to the **Rider** tab on the Android app and sign in as Rider 1 (`+919100000001` / OTP `123456`). Designed in high-contrast dark mode with `>= 56 px` touch targets for pre-dawn field use. Bottom tabs: **Route**, **Load**, **Offline Sync**.

### 5.1 Morning Route (`app/rider/index.tsx`)
- **Morning Shift Header:** Live completion progress bar (`done / total stops`), IST Lockout time, `ONLINE` / `OFFLINE` network badge, and **Exit** button.
- **Today | Tomorrow Preview Toggle:**
  - **Today:** Shows all sequenced delivery stops for the morning route (`#1`, `#2`, ...), customer address, highlighted amber **delivery instructions**, item pills (`Cow Milk 500 ml × 2`), and status badge (`scheduled`, `delivered`, `not_delivered`, or `(queued)` when offline).
  - **Tomorrow Preview:** Live preview driven directly by `effective_orders`. Whenever a consumer skips or pauses before `20:00` IST cut-off, that stop disappears from **Tomorrow Preview** immediately.
- **2-Tier Stop Actions:**
  - **Navigate (Google Maps):** Opens turn-by-turn Google Maps directions directly to the stop's `lat, lng` coordinates.
  - **Delivered (`>= 56 px`):** Records GPS location + timestamp (or queues in SQLite offline outbox), marks the stop delivered, debits the customer's wallet idempotently, and triggers notifications/streak rules. Blocked automatically if past `rider_lockout_time` without a valid pre-lockout time anchor.
  - **Failed (`>= 56 px`):** Opens the Stop Detail failure reason sheet (`Customer Unavailable`, `Gate Locked`, `Address Not Found`). Records `not_delivered` with **zero wallet charge** and notifies the customer + admin.

### 5.2 Stop Detail (`app/rider/stop/[id].tsx`)
- Tap any Today stop card to view full details: customer phone, full address, doorstep instructions banner, itemized SKU quantities, Google Maps navigation button, and full-width **Delivered** + **Failed (Reason Sheet)** buttons (`Customer Unavailable`, `Gate Locked`, `Address Not Found`).

### 5.3 Vehicle Load Summary (`app/rider/load.tsx`)
- Displays total crates/units to load at the dairy hub before starting the route, broken down per SKU (`Cow Milk 500 ml`, `Buffalo Milk`, `Fresh Curd`, etc.) with `LIVE` vs `LOCKED` badge after cut-off.

### 5.4 Offline Sync Queue (`app/rider/sync.tsx`)
- Powered by `expo-sqlite` (`outbox`) and native Android hardware uptime (`modules/monotonic-clock` → `SystemClock.elapsedRealtime()`).
- **How Offline Proof Works:**
  1. When online before `07:00` IST, the app fetches a cryptographic server `time_anchors` ID (`Anchor ... (Android monotonic)`).
  2. If the rider enters an underground parking garage or low-signal area (`OFFLINE` banner shown), taps on **Delivered** / **Failed** save to the local SQLite queue with `anchor_id`, monotonic `elapsed_ms`, GPS coordinates, and a unique `event_id` UUID.
  3. On reconnect—or when tapping **Sync Outbox Now**—events flush idempotently to `sync_rider_action`.
  4. The server computes `anchor.server_time + elapsed_ms` (ignoring the phone's wall clock!) and verifies it was pre-lockout and within `sync_grace_minutes` (`180` mins). Counter tiles track **Pending**, **Synced**, and **Rejected** (`LOCKED_OUT`, `GRACE_EXPIRED`, `UNVERIFIED_TIME` after device reboot).

---

## 6. Web Admin Panel — Features & How to Use

Open **https://worli-assignment.vercel.app** in a desktop or tablet browser and sign in with **`+919200000001`** (OTP `123456`). Left sidebar navigates all **8 Operations Modules**:

### 6.1 Dashboard (`dashboard.tsx`)
- **Live 10-Second Auto-Polling:** Displays 4 real-time KPI cards: **Completion Rate (%)**, **Delivered** (*Verified & charged*), **Pending** (*In rider queue*), and **Not Delivered** (*Zero wallet debit*).
- **Live Route Breakdown:** Progress bar and breakdown badges (`Total`, `Delivered`, `Pending`, `Missed`) per delivery route (*Worli Sea Face Route*, *Lower Parel Route*, etc.).
- **Reset Today’s Demo:** One-click button in the header to reset today's test stops to `scheduled` for clean repeatable demos.

### 6.2 Demand Sheet (`demand.tsx`)
- Defaults to tomorrow's date (`YYYY-MM-DD`, editable for any future/past date), polling every `10 s`.
- Shows **LIVE PREVIEW** badge before `20:00` IST cut-off and switches to **LOCKED (IMMUTABLE)** once frozen in `order_items`.
- Displays **Total Units**, **Gross Value (₹)**, **Active SKUs**, and per-SKU cards with quantity, rupee value, and customer count—dropping live whenever consumers skip or pause.

### 6.3 Products (`products.tsx`)
- Split Editor + Catalogue view:
  - Create or edit SKUs: **Name**, **Unit** (`500 ml`, `1 L`, `200 g`), **Price (₹)**, and category (**Milk** | **Dairy**).
  - Toggle any SKU active/inactive for consumer subscriptions.

### 6.4 Customers (`customers.tsx`)
- Search customers by name or `+91` phone number.
- Inspect route & stop sequence (`#seq`), current streak (`🔥`), active subscription summary, and current wallet balance badge.
- Tap **Adjust Wallet** to open the **Audit Wallet Adjustment Modal**: enter amount (`₹`), mandatory audit reason (`>= 5` characters), and click **`+ Credit`** or **`- Debit`** (recorded in `wallet_transactions` as an audited `manual` entry).

### 6.5 Riders (`riders.tsx`)
- **Create New Rider:** Enter **Rider Name**, **Phone (`+91...`)**, and optional **Route Name**. Calls the `admin-create-rider` Edge Function to provision both Auth and `users` records immediately (ready for mobile login with OTP `123456`).
- View the live roster of all active riders.

### 6.6 Routes (`routes.tsx`)
- **Create Route:** Name a route and bind it to any rider via quick-select chips.
- **Assign Customer to Route & Stop Sequence:** Pick a customer (including newly self-registered consumers), select their delivery route, set their `#seq` stop order (`1, 2, 3...`), and save. Changes reflect immediately in Rider stop ordering.

### 6.7 Offers (`offers.tsx`)
- Campaign KPIs: **Active / Total Offers**, **Total Redemptions**, and **Total Discount Given (₹)**.
- **Create Offer:** Choose **Recharge Bonus** (`Min Recharge ₹`, `Bonus ₹`) or **Intro Price** (`Intro Price / Unit ₹`, `Days`), configure `Starts At` / `Ends At` ISO timestamps and `Usage Limit / Customer`, and toggle active campaigns on/off.

### 6.8 Settings (`settings.tsx`)
- Configure core IST operational parameters enforced by all Postgres RPCs:
  - **Order Cutoff (`HH:MM` 24h IST)** — default `20:00`
  - **Rider Lockout (`HH:MM` 24h IST)** — default `07:00`
  - **Sync Grace (mins)** — default `180`
  - **Anchor Max Age (mins)** — default `360`
  - **Low Balance Threshold (days)** — default `2`

---

## 7. Step-by-Step Walkthrough Scenarios

### Walkthrough A: Real-Time Cut-off Loop (Consumer → Rider → Admin)
1. **Web Admin (`+919200000001`):** Open **Demand Sheet** (`tomorrow`), note total **Cow Milk 500 ml** units, and verify status shows **LIVE PREVIEW** (ensure Order Cutoff is later than current IST time, e.g. `23:59` in **Settings**).
2. **Android Rider (`+919100000001`):** Switch to **Tomorrow Preview** — confirm **Consumer 1** appears in the stop list.
3. **Android Consumer (`+919000000001`):** On **Home**, tap **Skip Tomorrow** → banner confirms skipped for tomorrow.
4. **Verify Cross-App Sync:** Pull/wait `10 s` on **Rider Tomorrow Preview** (stop disappears) and **Admin Demand Sheet** (Cow Milk count drops live).
5. **Test Late-Cutoff Clamping:** Set Admin **Settings → Order Cutoff** earlier than current IST time (e.g. `00:01`), then try skipping tomorrow on Consumer — the app warns that tomorrow is locked and clamps the skip to **day after tomorrow (`today + 2`)**. *(Remember to set Cutoff back to `23:59` or `20:00` afterward!)*

### Walkthrough B: Razorpay Recharge + Auto ₹100 Bonus
1. Sign in on Android as **Consumer Active** (`+919000000001`) → open **Wallet**.
2. Tap **`₹2,000`** chip → observe the green **₹100 Bonus on ₹2,000+ Recharge** banner.
3. Tap **Pay ₹2,000 via Razorpay** and complete Razorpay Test Mode checkout (`success@razorpay` UPI or test card).
4. Verify Wallet Balance rises by **₹2,100** and two new ledger rows (`recharge` `+₹2,000` and `recharge_bonus` `+₹100`) appear.

### Walkthrough C: ₹1 Milk Intro Offer (New Customer)
1. Sign in on Android as **Consumer New** (`+919000000099`, OTP `123456`) — or any brand-new `+91XXXXXXXXXX` number.
2. Open **Wallet** and recharge ₹500.
3. Open **Plans → Catalogue**, tap **Subscribe** on **Cow Milk (500 ml)** → verify the **₹1 Milk Intro Offer** eligibility banner appears, and subscribe for `1` or `2` units daily.
4. When delivered, the server charges only `₹1/unit` (up to `2` units/day) instead of `₹60/unit`.

### Walkthrough D: Morning Delivery, Failure Handling & Offline Queue
1. In **Web Admin**, ensure **Settings → Rider Lockout** is `23:59` and tap **Reset Today’s Demo** on **Dashboard**.
2. Sign in on Android as **Rider 1** (`+919100000001`).
3. Tap **Load** tab to inspect crate totals, then return to **Route → Today**.
4. On Stop `#1`, tap **Delivered** → stop badge turns green, customer wallet debits once, and **Admin Dashboard** completion rate increments automatically within `10 s`.
5. On Stop `#2`, tap **Failed** → select **Gate Locked** → stop turns red with **zero wallet charge**, and Admin + Consumer see the reason.
6. *(Offline test)* Enable Airplane Mode on Android → mark Stop `#3` **Delivered** (`delivered (queued)` shown) → check **Offline Sync** tab (`Pending: 1`, Monotonic Anchor active) → disable Airplane Mode → tap **Sync Outbox Now** (`Synced: 1`).
