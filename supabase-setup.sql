-- =====================================================================
-- Golden Stake — Complete Database Setup Script v2
-- Run this ONCE in Supabase → SQL Editor
-- Safe to run on existing databases (uses IF NOT EXISTS everywhere)
-- =====================================================================


-- ── 1. PROFILES TABLE ────────────────────────────────────────────────
-- The `profiles` table is created automatically by Supabase Auth.
-- We only add the columns our app needs.

alter table public.profiles add column if not exists full_name        text;
alter table public.profiles add column if not exists phone            text;
alter table public.profiles add column if not exists balance          decimal(18,2) default 0;
alter table public.profiles add column if not exists total_invested   decimal(18,2) default 0;
alter table public.profiles add column if not exists total_profit     decimal(18,2) default 0;
alter table public.profiles add column if not exists referral_code    text;
alter table public.profiles add column if not exists referred_by      uuid;
alter table public.profiles add column if not exists profit_bonus     decimal(5,2)  default 0;
alter table public.profiles add column if not exists is_admin         boolean       default false;
alter table public.profiles add column if not exists created_at       timestamptz   default now();
alter table public.profiles add column if not exists updated_at       timestamptz   default now();

-- Remove email column (email is stored in auth.users, not profiles)
alter table public.profiles drop column if exists email;

-- Make referral_code unique (only adds constraint if missing)
do $$
begin
  if not exists (
    select 1 from pg_indexes
    where tablename = 'profiles' and indexname = 'profiles_referral_code_key'
  ) then
    alter table public.profiles add constraint profiles_referral_code_key unique (referral_code);
  end if;
end $$;


-- ── 2. STAKING_PLANS TABLE ───────────────────────────────────────────

create table if not exists public.staking_plans (
  id           uuid         primary key default gen_random_uuid(),
  name         text         not null,
  duration_days integer     not null,
  apy_rate     decimal(5,2) not null,
  min_amount   decimal(18,2) not null default 50,
  is_active    boolean      default true,
  created_at   timestamptz  default now()
);


-- ── 3. TRANSACTIONS TABLE ────────────────────────────────────────────

create table if not exists public.transactions (
  id             uuid          primary key default gen_random_uuid(),
  user_id        uuid          references public.profiles(id) on delete cascade not null,
  type           text          not null check (type in ('deposit','withdrawal','stake','profit','commission','reward')),
  amount         decimal(18,2) not null,
  status         text          not null default 'pending'
                               check (status in ('pending','approved','rejected','cancelled','completed')),
  currency       text          not null default 'USDT',
  tx_hash        text,
  wallet_address text,
  notes          text,
  metadata       jsonb         default '{}',
  plan_id        uuid          references public.staking_plans(id),
  created_at     timestamptz   default now(),
  updated_at     timestamptz   default now()
);

-- Add any columns missing from an existing transactions table
alter table public.transactions add column if not exists currency       text          default 'USDT';
alter table public.transactions add column if not exists tx_hash        text;
alter table public.transactions add column if not exists wallet_address text;
alter table public.transactions add column if not exists notes          text;
alter table public.transactions add column if not exists metadata       jsonb         default '{}';
alter table public.transactions add column if not exists plan_id        uuid          references public.staking_plans(id);
alter table public.transactions add column if not exists updated_at     timestamptz   default now();


-- ── 4. NOTIFICATIONS TABLE ───────────────────────────────────────────

create table if not exists public.notifications (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        references public.profiles(id) on delete cascade not null,
  title      text        not null,
  message    text        not null,
  type       text        default 'info' check (type in ('info','success','warning','error')),
  is_read    boolean     default false,
  created_at timestamptz default now()
);


-- ── 5. SYSTEM_SETTINGS TABLE ─────────────────────────────────────────

create table if not exists public.system_settings (
  id                  uuid          primary key default gen_random_uuid(),
  usdt_wallet         text,
  btc_wallet          text,
  eth_wallet          text,
  gold_wallet         text,
  min_deposit         decimal(18,2) default 50,
  terms_and_conditions text,
  privacy_policy      text,
  support_whatsapp    text,
  support_telegram    text,
  override_gold_price decimal(18,2) default null,
  created_at          timestamptz   default now(),
  updated_at          timestamptz   default now()
);

-- Add override_gold_price to existing table if missing
alter table public.system_settings add column if not exists override_gold_price decimal(18,2) default null;


-- ── 6. ADMIN_SECRETS TABLE ───────────────────────────────────────────

create table if not exists public.admin_secrets (
  id                 uuid        primary key default gen_random_uuid(),
  telegram_bot_token text,
  admin_telegram_id  text,
  created_at         timestamptz default now(),
  updated_at         timestamptz default now()
);


-- ── 7. ROW LEVEL SECURITY ────────────────────────────────────────────

alter table public.profiles       enable row level security;
alter table public.transactions   enable row level security;
alter table public.notifications  enable row level security;
alter table public.system_settings enable row level security;
alter table public.admin_secrets  enable row level security;
alter table public.staking_plans  enable row level security;

-- Drop all old policies first (prevents "already exists" errors)
drop policy if exists "Users can view own profile"          on public.profiles;
drop policy if exists "Users can insert own profile"        on public.profiles;
drop policy if exists "Users can update own profile"        on public.profiles;
drop policy if exists "Service role full access profiles"   on public.profiles;

drop policy if exists "Users can view own transactions"     on public.transactions;
drop policy if exists "Users can insert own transactions"   on public.transactions;
drop policy if exists "Service role full access transactions" on public.transactions;

drop policy if exists "Users can view own notifications"    on public.notifications;
drop policy if exists "Service role full access notifications" on public.notifications;

drop policy if exists "Public can read active plans"        on public.staking_plans;
drop policy if exists "Service role full access staking_plans" on public.staking_plans;

drop policy if exists "Public can read settings"            on public.system_settings;
drop policy if exists "Service role full access settings"   on public.system_settings;

drop policy if exists "Service role only admin secrets"     on public.admin_secrets;

-- ── Profiles ──
create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id);

create policy "Users can insert own profile" on public.profiles
  for insert with check (auth.uid() = id);

create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id);

create policy "Service role full access profiles" on public.profiles
  for all using (auth.role() = 'service_role');

-- ── Transactions ──
-- Users read their own; our backend (service_role) handles all writes
create policy "Users can view own transactions" on public.transactions
  for select using (auth.uid() = user_id);

create policy "Service role full access transactions" on public.transactions
  for all using (auth.role() = 'service_role');

-- ── Notifications ──
create policy "Users can view own notifications" on public.notifications
  for select using (auth.uid() = user_id);

create policy "Service role full access notifications" on public.notifications
  for all using (auth.role() = 'service_role');

-- ── Staking Plans ──
create policy "Public can read active plans" on public.staking_plans
  for select using (true);

create policy "Service role full access staking_plans" on public.staking_plans
  for all using (auth.role() = 'service_role');

-- ── System Settings ──
create policy "Public can read settings" on public.system_settings
  for select using (true);

create policy "Service role full access settings" on public.system_settings
  for all using (auth.role() = 'service_role');

-- ── Admin Secrets ──
create policy "Service role only admin secrets" on public.admin_secrets
  for all using (auth.role() = 'service_role');


-- ── 8. DEFAULT SEED DATA ─────────────────────────────────────────────

-- Staking plans (on conflict do nothing = safe to re-run)
insert into public.staking_plans (name, duration_days, apy_rate, min_amount, is_active) values
  ('الخطة البرونزية', 30,  12.00,   50, true),
  ('الخطة الفضية',   90,  18.00,  200, true),
  ('الخطة الذهبية', 180,  24.00, 1000, true),
  ('خطة الماس',     365,  36.00, 5000, true)
on conflict do nothing;

-- System settings (one row only)
insert into public.system_settings (
  usdt_wallet, btc_wallet, eth_wallet, gold_wallet,
  min_deposit, support_whatsapp, support_telegram,
  terms_and_conditions, privacy_policy
) values (
  'TRX7NHqjeKQxGTCi8q8ZY4pL5GBXsciMPD',
  'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
  '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
  'gold_wallet_address_placeholder',
  50,
  '+1234567890',
  '@goldenstake_support',
  'شروط وأحكام منصة Golden Stake — العوائد المذكورة تقديرية وغير مضمونة. الاستثمار في العملات الرقمية ينطوي على مخاطر عالية.',
  'سياسة الخصوصية لمنصة Golden Stake — نحترم خصوصيتك ونلتزم بحماية بياناتك الشخصية.'
) on conflict do nothing;

-- Admin secrets placeholder row
insert into public.admin_secrets (telegram_bot_token, admin_telegram_id)
values ('', '')
on conflict do nothing;


-- ── 9. FORCE SCHEMA CACHE RELOAD ─────────────────────────────────────
-- This forces PostgREST to see the new columns and relationships immediately.
notify pgrst, 'reload schema';


-- =====================================================================
-- DONE ✓
-- After running this script:
-- 1. Go to Authentication → Users, find your account
-- 2. Copy your user UUID
-- 3. Run: update public.profiles set is_admin = true where id = 'YOUR-UUID-HERE';
-- =====================================================================
