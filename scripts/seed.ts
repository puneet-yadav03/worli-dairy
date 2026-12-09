/// <reference types="node" />
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

// Load .env manually if present (no extra dotenv dependency needed)
const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
}

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const AUTH_SECRET = process.env.AUTH_SECRET ?? 'worli-dev-auth-secret';

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Missing EXPO_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.');
  process.exit(1);
}

// Node 20 lacks global WebSocket; seed.ts only uses HTTP/PostgREST/Auth Admin API
if (typeof (globalThis as Record<string, unknown>).WebSocket === 'undefined') {
  (globalThis as Record<string, unknown>).WebSocket = class {};
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

function hmacHex(phone: string): string {
  return crypto.createHmac('sha256', AUTH_SECRET).update(phone).digest('hex');
}

function istDateOffset(daysOffset: number): string {
  const istMs = Date.now() + 330 * 60_000 + daysOffset * 86_400_000;
  const dt = new Date(istMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

function addressKeyOf(addr: string): string {
  return crypto.createHash('sha256').update(addr.toLowerCase().replace(/[^a-z0-9]/g, '')).digest('hex').slice(0, 16);
}

async function ensureAuthUser(phone: string, role: 'consumer' | 'rider' | 'admin'): Promise<string> {
  const email = `${phone.replace('+', '')}@worli.test`;
  const password = hmacHex(phone);

  const { data: existingProf } = await supabase
    .from('profiles')
    .select('id')
    .eq('phone', phone)
    .maybeSingle();

  if (existingProf?.id) {
    await supabase.auth.admin.updateUserById(existingProf.id, {
      email,
      password,
      email_confirm: true,
      app_metadata: { role }
    });
    return existingProf.id;
  }

  const { data: created, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role }
  });

  if (error || !created.user) {
    // Fallback lookup in case auth user exists without profile
    const { data: listRes } = await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
    const found = listRes?.users?.find((u) => u.email === email);
    if (found) {
      await supabase.auth.admin.updateUserById(found.id, {
        password,
        email_confirm: true,
        app_metadata: { role }
      });
      return found.id;
    }
    throw new Error(`Failed creating auth user ${phone}: ${error?.message}`);
  }

  return created.user.id;
}

const PRODUCTS = [
  { id: '11111111-1111-4111-8111-000000000001', name: 'Cow Milk', category: 'milk', unit_label: '500 ml', price_paise: 6000, is_active: true },
  { id: '11111111-1111-4111-8111-000000000002', name: 'Cow Milk', category: 'milk', unit_label: '1 L', price_paise: 11500, is_active: true },
  { id: '11111111-1111-4111-8111-000000000003', name: 'Buffalo Milk', category: 'milk', unit_label: '500 ml', price_paise: 7000, is_active: true },
  { id: '11111111-1111-4111-8111-000000000004', name: 'Toned Milk', category: 'milk', unit_label: '500 ml', price_paise: 3000, is_active: true },
  { id: '11111111-1111-4111-8111-000000000005', name: 'Fresh Curd', category: 'dairy', unit_label: '400 g', price_paise: 4500, is_active: true },
  { id: '11111111-1111-4111-8111-000000000006', name: 'Malai Paneer', category: 'dairy', unit_label: '200 g', price_paise: 9000, is_active: true },
  { id: '11111111-1111-4111-8111-000000000007', name: 'A2 Bilona Ghee', category: 'dairy', unit_label: '500 ml', price_paise: 35000, is_active: true },
  { id: '11111111-1111-4111-8111-000000000008', name: 'Cultured Butter', category: 'dairy', unit_label: '100 g', price_paise: 6000, is_active: true }
];

const ROUTE_IDS = {
  route1: '33333333-3333-4333-8333-000000000001',
  route2: '33333333-3333-4333-8333-000000000002'
};

const CONSUMER_NAMES = [
  'Aarav Mehta', 'Priya Sharma', 'Rohan Kulkarni', 'Neha Joshi', 'Vikram Desai',
  'Ananya Nair', 'Siddharth Rao', 'Kavita Iyer', 'Manish Patel', 'Divya Kapoor',
  'Karan Malhotra', 'Sneha Verma', 'Aditya Bhat', 'Pooja Gokhale', 'Nikhil Shetty',
  'Meera Menon', 'Rahul Sawant', 'Tanvi Chavan', 'Sagar Kamble', 'Ritu Pawar'
];

async function run() {
  console.log('Seeding settings, products, offers...');
  await supabase.from('app_settings').upsert([
    { key: 'order_cutoff_time', value: '20:00' },
    { key: 'rider_lockout_time', value: '07:00' },
    { key: 'sync_grace_minutes', value: 180 },
    { key: 'anchor_max_age_minutes', value: 360 },
    { key: 'low_balance_days', value: 2 },
    { key: 'milestones', value: { '7': 2000, '30': 10000, '90': 30000 } },
    { key: 'offer_caps', value: { intro_max_units_per_day: 2 } }
  ], { onConflict: 'key' });

  await supabase.from('products').upsert(PRODUCTS, { onConflict: 'id' });

  const nowMs = Date.now();
  await supabase.from('offers').upsert([
    {
      id: '22222222-2222-4222-8222-000000000001',
      name: '₹1 Milk Intro Offer (7 Days)',
      type: 'intro_price',
      config: { category: 'milk', unit_price_paise: 100, days: 7, max_units_per_day: 2 },
      eligibility: { new_subscribers_only: true },
      starts_at: new Date(nowMs - 30 * 86_400_000).toISOString(),
      ends_at: new Date(nowMs + 180 * 86_400_000).toISOString(),
      is_active: true,
      usage_limit_per_customer: 1
    },
    {
      id: '22222222-2222-4222-8222-000000000002',
      name: '₹100 Bonus on ₹2,000+ Recharge',
      type: 'recharge_bonus',
      config: { min_recharge_paise: 200000, bonus_paise: 10000 },
      eligibility: { min_recharge_paise: 200000 },
      starts_at: new Date(nowMs - 30 * 86_400_000).toISOString(),
      ends_at: new Date(nowMs + 180 * 86_400_000).toISOString(),
      is_active: true,
      usage_limit_per_customer: 5
    }
  ], { onConflict: 'id' });

  console.log('Seeding admin & riders...');
  const adminId = await ensureAuthUser('+919200000001', 'admin');
  await supabase.from('profiles').upsert({
    id: adminId,
    role: 'admin',
    phone: '+919200000001',
    name: 'Worli Dairy Admin'
  }, { onConflict: 'id' });

  const rider1Id = await ensureAuthUser('+919100000001', 'rider');
  await supabase.from('profiles').upsert({
    id: rider1Id,
    role: 'rider',
    phone: '+919100000001',
    name: 'Ramesh Patil'
  }, { onConflict: 'id' });

  const rider2Id = await ensureAuthUser('+919100000002', 'rider');
  await supabase.from('profiles').upsert({
    id: rider2Id,
    role: 'rider',
    phone: '+919100000002',
    name: 'Suresh Sawant'
  }, { onConflict: 'id' });

  await supabase.from('routes').upsert([
    { id: ROUTE_IDS.route1, name: 'Worli Sea Face Route', rider_id: rider1Id, is_active: true },
    { id: ROUTE_IDS.route2, name: 'Lower Parel Route', rider_id: rider2Id, is_active: true }
  ], { onConflict: 'id' });

  console.log('Seeding 20 active consumers + 1 new consumer...');
  const startHistory = istDateOffset(-10);
  const consumerIds: string[] = [];

  for (let i = 1; i <= 20; i++) {
    const phone = `+9190000000${String(i).padStart(2, '0')}`;
    const uid = await ensureAuthUser(phone, 'consumer');
    consumerIds.push(uid);

    const isRoute1 = i <= 10;
    const routeId = isRoute1 ? ROUTE_IDS.route1 : ROUTE_IDS.route2;
    const seq = isRoute1 ? i : i - 10;
    const addr = isRoute1
      ? `Flat ${100 + i}, Sea View Towers, Worli Sea Face, Mumbai 400018`
      : `B-${200 + i}, Peninsula Park, Lower Parel, Mumbai 400013`;

    await supabase.from('profiles').upsert({
      id: uid,
      role: 'consumer',
      phone,
      name: CONSUMER_NAMES[i - 1]!,
      address_line: addr,
      lat: 19.005 + i * 0.0008,
      lng: 72.815 + i * 0.0006,
      delivery_instructions: i % 2 === 0 ? 'Leave in milk bag outside door' : 'Ring bell once and leave at gate',
      route_id: routeId,
      route_seq: seq,
      address_key: addressKeyOf(addr)
    }, { onConflict: 'id' });

    const isLowBalance = i === 19 || i === 20;
    const initialWallet = isLowBalance ? 3000 : 120000;
    await supabase.from('wallet_accounts').upsert({
      customer_id: uid,
      balance_paise: initialWallet
    }, { onConflict: 'customer_id' });

    await supabase.from('wallet_transactions').upsert({
      customer_id: uid,
      type: 'recharge',
      amount_paise: initialWallet,
      balance_after_paise: initialWallet,
      reason: 'Initial seeded balance',
      idempotency_key: `seed:init:${uid}`
    }, { onConflict: 'idempotency_key' });

    const prodIdx = (i - 1) % 4;
    const prod = PRODUCTS[prodIdx]!;
    const frequency = i % 3 === 0 ? 'alternate' : i % 5 === 0 ? 'weekdays' : 'daily';
    const weekdays = frequency === 'weekdays' ? [1, 2, 3, 4, 5] : [];

    // Upsert active subscription cleanly
    const { data: existingSub } = await supabase
      .from('subscriptions')
      .select('id')
      .eq('customer_id', uid)
      .eq('product_id', prod.id)
      .eq('status', 'active')
      .maybeSingle();

    if (!existingSub) {
      await supabase.from('subscriptions').insert({
        customer_id: uid,
        product_id: prod.id,
        quantity: i === 1 ? 2 : 1,
        frequency,
        weekdays,
        start_date: startHistory,
        status: 'active'
      });
    }

    // Consumer #1 has streak 8 and passed 7-day milestone
    if (i === 1) {
      await supabase.from('streaks').upsert({
        customer_id: uid,
        current_streak: 8,
        longest_streak: 8,
        last_counted_date: istDateOffset(-1)
      }, { onConflict: 'customer_id' });

      await supabase.from('milestone_rewards').upsert({
        customer_id: uid,
        milestone: 7,
        reward_paise: 2000
      }, { onConflict: 'customer_id,milestone' });

      await supabase.from('wallet_transactions').upsert({
        customer_id: uid,
        type: 'milestone_reward',
        amount_paise: 2000,
        balance_after_paise: initialWallet + 2000,
        reason: '7-day delivery streak reward',
        idempotency_key: `milestone:${uid}:7`
      }, { onConflict: 'idempotency_key' });

      await supabase.from('wallet_accounts').update({
        balance_paise: initialWallet + 2000
      }).eq('customer_id', uid);
    } else {
      await supabase.from('streaks').upsert({
        customer_id: uid,
        current_streak: i % 4,
        longest_streak: i % 4 + 2,
        last_counted_date: istDateOffset(-1)
      }, { onConflict: 'customer_id' });
    }
  }

  // Extra new consumer (+919000000099) with ₹0 and no subscription
  const newConsumerId = await ensureAuthUser('+919000000099', 'consumer');
  await supabase.from('profiles').upsert({
    id: newConsumerId,
    role: 'consumer',
    phone: '+919000000099',
    name: 'New Worli Customer',
    address_line: 'Flat 12, Worli Hill Road, Mumbai 400018',
    lat: 19.012,
    lng: 72.819,
    delivery_instructions: 'Call on arrival',
    address_key: addressKeyOf('Flat 12, Worli Hill Road, Mumbai 400018')
  }, { onConflict: 'id' });
  await supabase.from('wallet_accounts').upsert({ customer_id: newConsumerId, balance_paise: 0 }, { onConflict: 'customer_id' });
  await supabase.from('streaks').upsert({ customer_id: newConsumerId, current_streak: 0, longest_streak: 0 }, { onConflict: 'customer_id' });

  console.log('Seeding 7-day history + today open route...');
  for (let d = -7; d <= -1; d++) {
    const dt = istDateOffset(d);
    await supabase.rpc('lock_day', { p_date: dt, p_force: true });
    // Ensure any cron-expired orders in the seeded 7-day window are reset before applying history
    await supabase
      .from('orders')
      .update({ status: 'scheduled', failure_reason: null })
      .eq('delivery_date', dt)
      .eq('status', 'not_delivered')
      .eq('failure_reason', 'missed_delivery_window');
    // Mark orders in history as delivered or occasional not_delivered
    const { data: dayOrders } = await supabase
      .from('orders')
      .select('id, customer_id, gross_paise')
      .eq('delivery_date', dt);

    for (const ord of dayOrders ?? []) {
      const idx = consumerIds.indexOf(ord.customer_id);
      const isFailed = idx === 4 && d === -3;
      if (isFailed) {
        await supabase
          .from('orders')
          .update({ status: 'not_delivered', failure_reason: 'gate_locked', paid_in_full: false })
          .eq('id', ord.id)
          .eq('status', 'scheduled');
      } else {
        const { data: updatedOrd } = await supabase
          .from('orders')
          .update({
            status: 'delivered',
            verification: 'online',
            accepted_event_time: `${dt}T01:05:00Z`,
            paid_in_full: true
          })
          .eq('id', ord.id)
          .eq('status', 'scheduled')
          .select('id')
          .maybeSingle();

        if (updatedOrd) {
          const { data: wallet } = await supabase
            .from('wallet_accounts')
            .select('balance_paise')
            .eq('customer_id', ord.customer_id)
            .single();
          const newBal = (wallet?.balance_paise ?? 0) - ord.gross_paise;
          await supabase.from('wallet_transactions').upsert({
            customer_id: ord.customer_id,
            type: 'delivery_debit',
            amount_paise: -ord.gross_paise,
            balance_after_paise: newBal,
            ref_type: 'order',
            ref_id: ord.id,
            reason: `Delivery ${dt}`,
            idempotency_key: `delivery:${ord.id}`
          }, { onConflict: 'idempotency_key' });
          await supabase.from('wallet_accounts').update({ balance_paise: newBal }).eq('customer_id', ord.customer_id);
        }
      }
    }
    await supabase
      .from('day_locks')
      .update({ finalized_at: new Date().toISOString() })
      .eq('delivery_date', dt);
  }

  // Ensure rich in-app notifications exist for Consumer #1 & low-balance Consumer #19
  const c1 = consumerIds[0];
  if (c1) {
    const { count: c1Notifs } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', c1);
    if ((c1Notifs ?? 0) === 0) {
      await supabase.from('notifications').insert([
        {
          user_id: c1,
          title: 'Milk Delivered',
          body: `Your order for ${istDateOffset(-1)} was delivered. Charged ₹120.00.`
        },
        {
          user_id: c1,
          title: '7-Day Streak Unlocked!',
          body: 'Congrats on 7 consecutive paid deliveries! ₹20 credited to your wallet.'
        },
        {
          user_id: c1,
          title: '₹100 Recharge Bonus Available',
          body: 'Recharge ₹2,000 or more via Razorpay to receive ₹100 instant bonus.'
        }
      ]);
    }
  }

  const c19 = consumerIds[18];
  if (c19) {
    const { count: c19Notifs } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', c19);
    if ((c19Notifs ?? 0) === 0) {
      await supabase.from('notifications').insert({
        user_id: c19,
        title: 'Low Wallet Balance',
        body: 'Your balance covers less than 2 delivery days. Recharge soon to keep your streak.'
      });
    }
  }

  // Refresh today's route so Rider always has open stops after re-seeding
  const todayStr = istDateOffset(0);
  await supabase
    .from('orders')
    .update({ status: 'scheduled', failure_reason: null })
    .eq('delivery_date', todayStr)
    .eq('status', 'not_delivered')
    .eq('failure_reason', 'missed_delivery_window');
  await supabase.from('day_locks').update({ finalized_at: null }).eq('delivery_date', todayStr);
  await supabase.rpc('lock_day', { p_date: todayStr, p_force: true });

  console.log('Seed completed cleanly!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
