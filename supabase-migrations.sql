-- Golden Stake Supabase Migration
-- Run this in Supabase SQL Editor

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- If you ran the migration before and have an 'email' column on profiles, run this:
-- alter table public.profiles drop column if exists email;

-- Profiles table (extends Supabase auth.users)
-- Note: email is stored in auth.users, not here. Use supabase.auth.admin.getUserById() to get email.
create table if not exists public.profiles (
  id uuid references auth.users(id) on delete cascade primary key,
  full_name text,
  phone text,
  balance decimal(18,2) default 0,
  total_invested decimal(18,2) default 0,
  total_profit decimal(18,2) default 0,
  referral_code text unique,
  referred_by uuid references public.profiles(id),
  profit_bonus decimal(5,2) default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Staking plans table
create table if not exists public.staking_plans (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  duration_days integer not null,
  apy_rate decimal(5,2) not null,
  min_amount decimal(18,2) not null default 50,
  is_active boolean default true,
  created_at timestamptz default now()
);

-- Transactions table (deposits, withdrawals, stakes, profits)
create table if not exists public.transactions (
  id uuid primary key default uuid_generate_v4(),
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

-- Notifications table
create table if not exists public.notifications (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.profiles(id) on delete cascade not null,
  title text not null,
  message text not null,
  type text default 'info' check (type in ('info', 'success', 'warning', 'error')),
  is_read boolean default false,
  created_at timestamptz default now()
);

-- System settings: split into public config and private admin secrets
-- Public config (wallet addresses, min deposit, support links, legal texts)
create table if not exists public.system_settings (
  id uuid primary key default uuid_generate_v4(),
  usdt_wallet text,
  btc_wallet text,
  eth_wallet text,
  gold_wallet text,
  min_deposit decimal(18,2) default 50,
  terms_and_conditions text,
  privacy_policy text,
  support_whatsapp text,
  support_telegram text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Admin secrets table: telegram credentials — never exposed to clients
create table if not exists public.admin_secrets (
  id uuid primary key default uuid_generate_v4(),
  telegram_bot_token text,
  admin_telegram_id text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Insert default staking plans
insert into public.staking_plans (name, duration_days, apy_rate, min_amount, is_active) values
  ('الخطة البرونزية', 30, 12, 50, true),
  ('الخطة الفضية', 90, 18, 200, true),
  ('الخطة الذهبية', 180, 24, 1000, true)
on conflict do nothing;

-- Insert default system settings (wallet addresses and public config only)
insert into public.system_settings (
  usdt_wallet, btc_wallet, eth_wallet, gold_wallet,
  min_deposit,
  terms_and_conditions, privacy_policy,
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

-- Insert empty admin secrets row (populate via server env vars, never directly)
insert into public.admin_secrets (telegram_bot_token, admin_telegram_id)
values ('', '')
on conflict do nothing;

-- Row Level Security policies
alter table public.profiles enable row level security;
alter table public.transactions enable row level security;
alter table public.notifications enable row level security;
alter table public.system_settings enable row level security;
alter table public.admin_secrets enable row level security;

-- Allow users to read their own profile
create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id);

create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id);

-- Allow service role full access (for our backend API)
create policy "Service role full access profiles" on public.profiles
  for all using (auth.role() = 'service_role');

create policy "Service role full access transactions" on public.transactions
  for all using (auth.role() = 'service_role');

create policy "Service role full access notifications" on public.notifications
  for all using (auth.role() = 'service_role');

-- Staking plans public read
create policy "Public can read active plans" on public.staking_plans
  for select using (is_active = true);

-- System settings: service role only (API reads and returns safe fields to clients)
-- No direct client access — all reads go through Express backend which strips secrets
create policy "Service role full access settings" on public.system_settings
  for all using (auth.role() = 'service_role');

-- Admin secrets: strictly service role only — no client access ever
create policy "Service role only admin secrets" on public.admin_secrets
  for all using (auth.role() = 'service_role');
