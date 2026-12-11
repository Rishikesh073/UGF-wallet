-- ============================================================================
-- UGF Wallet v2 — Community Auctions, Customer Profiles & Realtime Notifications
-- Run this in Supabase SQL Editor, then enable Realtime for `auctions` & `notifications`
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Customers / Users (Wallet-authenticated)
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  wallet_address text unique not null,
  display_name text,
  avatar_seed text,
  notification_preferences jsonb not null default '{"community": true, "bids": true, "outbid": true, "settled": true}'::jsonb,
  last_notifications_read_at timestamptz not null default to_timestamp(0),
  created_at timestamptz not null default now()
);

alter table public.users add column if not exists notification_preferences jsonb not null default '{"community": true, "bids": true, "outbid": true, "settled": true}'::jsonb;

create index if not exists idx_users_wallet on public.users (wallet_address);

-- 2. Auctions (Indexed by seller & active state; includes reserve_price_raw, tx_hash, created_at)
create table if not exists public.auctions (
  id uuid primary key default gen_random_uuid(),
  onchain_auction_id text not null,
  seller text not null,
  nft_contract text not null,
  token_id text not null,
  nft_name text not null,
  badge_type text,
  payment_token text not null,
  reserve_price_raw text not null,
  start_price numeric not null,
  min_increment numeric not null default 0.01,
  current_bid numeric not null,
  current_bidder text,
  winning_bid_payload jsonb,
  ends_at timestamptz not null,
  tx_hash text,
  settled boolean not null default false,
  settlement_tx_hash text,
  created_at timestamptz not null default now()
);

alter table public.auctions add column if not exists badge_type text;

create index if not exists idx_auctions_seller on public.auctions (seller);
create index if not exists idx_auctions_active on public.auctions (settled, ends_at);

-- 3. Bids (Off-chain EIP-712 verified)
create table if not exists public.bids (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.auctions(id) on delete cascade,
  bidder text not null,
  amount numeric not null,
  amount_raw text not null,
  nonce text not null,
  deadline text not null,
  signature text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_bids_auction_amount on public.bids (auction_id, amount desc);
create index if not exists idx_bids_bidder on public.bids (bidder);

-- 4. Notifications (Broadcast when recipient_wallet IS NULL; per-user read via users.last_notifications_read_at)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_wallet text,
  type text not null check (type in ('NEW_AUCTION', 'OUTBID', 'SETTLED')),
  auction_id uuid references public.auctions(id) on delete cascade,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_recipient on public.notifications (recipient_wallet, created_at desc);

-- ============================================================================
-- Row-Level Security (RLS)
-- Public read for marketplace discovery; all writes go through /api/* (service_role)
-- ============================================================================
alter table public.users enable row level security;
alter table public.auctions enable row level security;
alter table public.bids enable row level security;
alter table public.notifications enable row level security;

drop policy if exists "Public read users" on public.users;
create policy "Public read users" on public.users
  for select using (true);

drop policy if exists "Public read auctions" on public.auctions;
create policy "Public read auctions" on public.auctions
  for select using (true);

drop policy if exists "Public read bids" on public.bids;
create policy "Public read bids" on public.bids
  for select using (true);

drop policy if exists "Public read notifications" on public.notifications;
create policy "Public read notifications" on public.notifications
  for select using (true);

-- Enable Realtime on auctions, bids & notifications
do $$
begin
  alter publication supabase_realtime add table public.auctions;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.bids;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null;
end $$;
