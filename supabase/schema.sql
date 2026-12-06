-- Better Splitwise: Production Supabase Postgres Schema with Strict Row-Level Security (RLS)
-- All monetary amounts are stored as BIGINT paise (1 INR = 100 paise) — zero floating-point drift.

create extension if not exists "pgcrypto";

-- 1. User Profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  upi_id text check (upi_id is null or upi_id ~ '^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$'),
  avatar_color text not null default '#0D9488',
  weekly_cap_paise bigint check (weekly_cap_paise is null or weekly_cap_paise > 0),
  monthly_cap_paise bigint check (monthly_cap_paise is null or monthly_cap_paise > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Squads / Groups
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  emoji text not null default '☕' check (char_length(emoji) <= 8),
  simplify_debts boolean not null default true,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

-- 3. Group Membership (drives all RLS access)
create table if not exists public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- 4. Expenses (soft-deleted for transparent audit trail)
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  total_paise bigint not null check (total_paise > 0 and total_paise <= 100000000),
  category text not null check (category in ('Food', 'Chai/Snacks', 'Fuel/Ride', 'Hangout', 'Groceries', 'Stay/Rent', 'Other')),
  note text not null default '' check (char_length(note) <= 120),
  split_method text not null check (split_method in ('equal', 'exact', 'percent', 'shares')),
  recurring text not null default 'none' check (recurring in ('none', 'weekly', 'monthly')),
  occurred_at timestamptz not null default now(),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id),
  updated_at timestamptz,
  deleted_by uuid references public.profiles(id),
  deleted_at timestamptz
);

create table if not exists public.expense_payers (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  member_id uuid not null references public.profiles(id),
  amount_paise bigint not null check (amount_paise > 0),
  primary key (expense_id, member_id)
);

create table if not exists public.expense_shares (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  member_id uuid not null references public.profiles(id),
  amount_paise bigint not null check (amount_paise >= 0),
  raw_weight numeric(10, 2),
  primary key (expense_id, member_id)
);

-- 5. Honor-System UPI Settlements (revertible, never silently erased)
create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  from_user_id uuid not null references public.profiles(id),
  to_user_id uuid not null references public.profiles(id),
  amount_paise bigint not null check (amount_paise > 0 and amount_paise <= 100000000),
  note text not null default '' check (char_length(note) <= 120),
  upi_id_used text not null check (upi_id_used ~ '^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$'),
  settled_at timestamptz not null default now(),
  created_by uuid not null references public.profiles(id),
  reverted_at timestamptz,
  reverted_by uuid references public.profiles(id),
  revert_reason text check (revert_reason is null or char_length(revert_reason) <= 120),
  check (from_user_id <> to_user_id)
);

-- Performance indexes
create index if not exists idx_group_members_user on public.group_members(user_id);
create index if not exists idx_expenses_group_occurred on public.expenses(group_id, occurred_at desc);
create index if not exists idx_settlements_group_settled on public.settlements(group_id, settled_at desc);

-- Helper function to check group membership cleanly inside RLS policies
create or replace function public.is_group_member(target_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.group_members gm
    where gm.group_id = target_group_id
      and gm.user_id = auth.uid()
  );
$$;

-- Enable RLS on all tables
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_payers enable row level security;
alter table public.expense_shares enable row level security;
alter table public.settlements enable row level security;

-- Profiles: users can view squadmates in shared groups, and edit only their own profile
create policy "profiles_select_shared" on public.profiles
  for select using (
    id = auth.uid()
    or exists (
      select 1 from public.group_members gm1
      join public.group_members gm2 on gm1.group_id = gm2.group_id
      where gm1.user_id = auth.uid() and gm2.user_id = profiles.id
    )
  );

create policy "profiles_insert_self" on public.profiles
  for insert with check (id = auth.uid());

create policy "profiles_update_self" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

-- Groups: visible & editable to group members; creator inserts
create policy "groups_select_member" on public.groups
  for select using (public.is_group_member(id));

create policy "groups_insert_creator" on public.groups
  for insert with check (created_by = auth.uid());

create policy "groups_update_member" on public.groups
  for update using (public.is_group_member(id)) with check (public.is_group_member(id));

-- Group members: members can view roster and invite friends
create policy "group_members_select" on public.group_members
  for select using (public.is_group_member(group_id));

create policy "group_members_insert" on public.group_members
  for insert with check (
    public.is_group_member(group_id)
    or exists (select 1 from public.groups g where g.id = group_id and g.created_by = auth.uid())
  );

-- Expenses & Splits: strictly scoped to group members
create policy "expenses_select_member" on public.expenses
  for select using (public.is_group_member(group_id));

create policy "expenses_insert_member" on public.expenses
  for insert with check (public.is_group_member(group_id) and created_by = auth.uid());

create policy "expenses_update_member" on public.expenses
  for update using (public.is_group_member(group_id)) with check (public.is_group_member(group_id));

create policy "expense_payers_member" on public.expense_payers
  for all using (
    exists (select 1 from public.expenses e where e.id = expense_id and public.is_group_member(e.group_id))
  );

create policy "expense_shares_member" on public.expense_shares
  for all using (
    exists (select 1 from public.expenses e where e.id = expense_id and public.is_group_member(e.group_id))
  );

-- Settlements: any group member can log or revert honor-system payments inside their group
create policy "settlements_select_member" on public.settlements
  for select using (public.is_group_member(group_id));

create policy "settlements_insert_member" on public.settlements
  for insert with check (public.is_group_member(group_id) and created_by = auth.uid());

create policy "settlements_update_member" on public.settlements
  for update using (public.is_group_member(group_id)) with check (public.is_group_member(group_id));
