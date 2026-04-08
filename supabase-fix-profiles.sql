-- =====================================================================
-- Golden Stake: Fix Profiles Table
-- Run this in Supabase → SQL Editor
-- It safely adds missing columns without touching existing data
-- =====================================================================

-- Add missing columns to profiles table (safe, skips if already exists)
alter table public.profiles add column if not exists full_name text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists balance decimal(18,2) default 0;
alter table public.profiles add column if not exists total_invested decimal(18,2) default 0;
alter table public.profiles add column if not exists total_profit decimal(18,2) default 0;
alter table public.profiles add column if not exists referral_code text;
alter table public.profiles add column if not exists referred_by uuid references public.profiles(id);
alter table public.profiles add column if not exists profit_bonus decimal(5,2) default 0;
alter table public.profiles add column if not exists updated_at timestamptz default now();

-- Remove email column if it exists (email is in auth.users, not profiles)
alter table public.profiles drop column if exists email;

-- Make referral_code unique if not already
do $$
begin
  if not exists (
    select 1 from pg_indexes
    where tablename = 'profiles' and indexname = 'profiles_referral_code_key'
  ) then
    alter table public.profiles add constraint profiles_referral_code_key unique (referral_code);
  end if;
end $$;

-- Ensure staking_plans table exists with all required columns
create table if not exists public.staking_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  duration_days integer not null,
  apy_rate decimal(5,2) not null,
  min_amount decimal(18,2) not null default 50,
  is_active boolean default true,
  created_at timestamptz default now()
);

-- Ensure transactions table exists
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade not null,
  type text not null check (type in ('deposit', 'withdrawal', 'stake', 'profit', 'commission')),
  amount decimal(18,2) not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  currency text not null default 'USDT',
  tx_hash text,
  wallet_address text,
  notes text,
  metadata jsonb default '{}',
  plan_id uuid references public.staking_plans(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Ensure notifications table exists
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade not null,
  title text not null,
  message text not null,
  type text default 'info' check (type in ('info', 'success', 'warning', 'error')),
  is_read boolean default false,
  created_at timestamptz default now()
);

-- Ensure system_settings table exists
create table if not exists public.system_settings (
  id uuid primary key default gen_random_uuid(),
  usdt_wallet text,
  btc_wallet text,
  eth_wallet text,
  gold_wallet text,
  min_deposit decimal(18,2) default 50,
  terms_and_conditions text,
  privacy_policy text,
  support_whatsapp text,
  support_telegram text,
  override_gold_price decimal(18,2) default null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Add override_gold_price if missing from existing tables
alter table public.system_settings add column if not exists override_gold_price decimal(18,2) default null;

-- Ensure admin_secrets table exists
create table if not exists public.admin_secrets (
  id uuid primary key default gen_random_uuid(),
  telegram_bot_token text,
  admin_telegram_id text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.transactions enable row level security;
alter table public.notifications enable row level security;
alter table public.system_settings enable row level security;
alter table public.admin_secrets enable row level security;
alter table public.staking_plans enable row level security;

-- Drop existing policies first to avoid conflicts
drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists "Service role full access profiles" on public.profiles;
drop policy if exists "Service role full access transactions" on public.transactions;
drop policy if exists "Service role full access notifications" on public.notifications;
drop policy if exists "Public can read active plans" on public.staking_plans;
drop policy if exists "Service role full access settings" on public.system_settings;
drop policy if exists "Service role only admin secrets" on public.admin_secrets;
drop policy if exists "Service role full access staking_plans" on public.staking_plans;

-- Recreate policies
create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id);

create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id);

create policy "Service role full access profiles" on public.profiles
  for all using (auth.role() = 'service_role');

create policy "Service role full access transactions" on public.transactions
  for all using (auth.role() = 'service_role');

create policy "Service role full access notifications" on public.notifications
  for all using (auth.role() = 'service_role');

create policy "Public can read active plans" on public.staking_plans
  for select using (is_active = true);

create policy "Service role full access staking_plans" on public.staking_plans
  for all using (auth.role() = 'service_role');

create policy "Service role full access settings" on public.system_settings
  for all using (auth.role() = 'service_role');

create policy "Service role only admin secrets" on public.admin_secrets
  for all using (auth.role() = 'service_role');

-- =====================================================================
-- Seed default staking plans
-- =====================================================================
insert into public.staking_plans (name, duration_days, apy_rate, min_amount, is_active) values
  ('الخطة البرونزية', 30, 12, 50, true),
  ('الخطة الفضية', 90, 18, 200, true),
  ('الخطة الذهبية', 180, 24, 1000, true)
on conflict do nothing;

-- Seed default system settings
insert into public.system_settings (
  usdt_wallet, btc_wallet, eth_wallet, gold_wallet,
  min_deposit, terms_and_conditions, privacy_policy,
  support_whatsapp, support_telegram
) values (
  'TRX7NHqjeKQxGTCi8q8ZY4pL5GBXsciMPD',
  'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
  '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
  'gold_wallet_address',
  50,
  'شروط وأحكام منصة Golden Stake - العوائد تقديرية وغير مضمونة.',
  'سياسة الخصوصية - نحترم خصوصيتك.',
  '+1234567890',
  '@goldenstake_support'
) on conflict do nothing;

-- Seed empty admin secrets row
insert into public.admin_secrets (telegram_bot_token, admin_telegram_id)
values ('', '')
on conflict do nothing;
