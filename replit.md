# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: Supabase (PostgreSQL)
- **Auth**: Supabase Auth (email/password)
- **Validation**: Zod (`zod/v4`)
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Mobile**: Expo (React Native + Expo Router)

## Artifacts

### Golden Stake (Mobile App)
- **Kind**: mobile (Expo)
- **Dir**: `artifacts/golden-stake`
- **Description**: Premium Arabic crypto & gold staking investment platform
- **Features**:
  - Login / Register / Forgot Password screens
  - Home dashboard with balance, stats, recent transactions
  - Investment screen (staking plans + active stakes)
  - Wallet screen (deposit, withdraw, transaction history)
  - Referral screen (code share, team table, commissions)
  - Live CoinGecko price ticker (BTC/ETH/USDT/GOLD)
  - RTL Arabic UI, dark premium theme (#D4AF37 gold, #121212 black)
  - Viral referral engine (10% commission for referrer, +1% bonus for referred)
  - Telegram bot admin alerts on register/deposit/withdraw

### API Server
- **Kind**: api (Express)
- **Dir**: `artifacts/api-server`
- **Port**: 8080
- **Routes**:
  - `POST /api/auth/register` — Register with optional referral code
  - `POST /api/auth/login` — Login, returns JWT
  - `GET /api/profile` — Get authenticated user profile
  - `GET /api/staking-plans` — List active staking plans
  - `GET /api/stakes` — Get user's stakes
  - `POST /api/stakes` — Create new stake
  - `POST /api/stakes/:id/cancel` — Cancel stake (returns principal only)
  - `GET /api/transactions` — Get deposit/withdrawal history
  - `POST /api/transactions/deposit` — Submit deposit request
  - `POST /api/transactions/withdraw` — Submit withdrawal request
  - `GET /api/referrals` — Get referral info and team
  - `GET /api/notifications` — Get notifications
  - `GET /api/settings` — Get system settings (wallet addresses, depositInstructionImage, etc.)
  - `POST /api/upload/deposit-proof` — Upload deposit proof image (base64 → Supabase Storage)
  - `GET /api/admin/settings-full` — Full admin settings including depositInstructionImage
  - `PATCH /api/admin/settings` — Update settings including depositInstructionImage

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks from OpenAPI spec
- `pnpm --filter @workspace/api-server run dev` — run API server locally
- `pnpm --filter @workspace/golden-stake run dev` — run Expo app

## Supabase

- **URL**: https://vwfdywbwkaaqyvdmyhty.supabase.co
- **Tables**: profiles, staking_plans, transactions, notifications, system_settings
- **Migration SQL**: `supabase-migrations.sql` in project root

## Environment

- `EXPO_PUBLIC_DOMAIN` — Set automatically in Expo workflow from `$REPLIT_DEV_DOMAIN`
- Supabase keys hardcoded in `artifacts/api-server/src/lib/supabase.ts`

## Business Rules

- Stake cancellation: returns principal only, no profit
- Referral: referrer gets 10% of referee's net profit as commission
- Referred user gets +1% profit bonus on all stakes
- Telegram alerts fired on: new registration, deposit request, withdrawal request
- Admin configures wallet addresses and Telegram settings via `system_settings` table
