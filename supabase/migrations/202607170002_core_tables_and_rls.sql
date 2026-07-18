-- Reground core data model and row-level security.
-- Run after 202607170001_profiles.sql.

create table if not exists public.checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in (
    'anxious', 'guilty', 'numb', 'angry_resentful', 'holding_on_okay'
  )),
  status text not null default 'waiting' check (status in ('waiting', 'matched', 'expired')),
  created_at timestamptz not null default now()
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  checkin_a uuid not null references public.checkins(id) on delete cascade,
  checkin_b uuid not null references public.checkins(id) on delete cascade,
  match_tier integer not null check (match_tier in (1, 2, 3)),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ended_at timestamptz,
  constraint matches_distinct_users check (user_a <> user_b),
  constraint matches_ends_after_creation check (ended_at is null or ended_at >= created_at),
  constraint matches_expires_after_creation check (expires_at > created_at)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(btrim(content)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists checkins_waiting_lookup_idx
  on public.checkins (category, created_at)
  where status = 'waiting';
create index if not exists checkins_user_created_idx on public.checkins (user_id, created_at desc);
create index if not exists matches_user_a_idx on public.matches (user_a, expires_at desc);
create index if not exists matches_user_b_idx on public.matches (user_b, expires_at desc);
create index if not exists messages_match_created_idx on public.messages (match_id, created_at);
create index if not exists reports_match_created_idx on public.reports (match_id, created_at desc);

alter table public.checkins enable row level security;
alter table public.matches enable row level security;
alter table public.messages enable row level security;
alter table public.reports enable row level security;

-- Profiles are private. A signed-in user can create and read only their own row.
drop policy if exists "Users can update their own profile" on public.profiles;

-- Check-ins are visible and mutable only to their owner.
create policy "Users can read their own checkins"
  on public.checkins for select
  using (auth.uid() = user_id);

create policy "Users can create their own checkins"
  on public.checkins for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own checkins"
  on public.checkins for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own checkins"
  on public.checkins for delete
  using (auth.uid() = user_id);

-- A match is accessible only while active and only to its two participants.
create policy "Participants can read active matches"
  on public.matches for select
  using (
    (auth.uid() = user_a or auth.uid() = user_b)
    and ended_at is null
    and expires_at > now()
  );

create policy "Participants can end active matches"
  on public.matches for update
  using (
    (auth.uid() = user_a or auth.uid() = user_b)
    and ended_at is null
    and expires_at > now()
  )
  with check (auth.uid() = user_a or auth.uid() = user_b);

-- Messages are immutable and can only be read or sent by active-match participants.
create policy "Participants can read active match messages"
  on public.messages for select
  using (
    exists (
      select 1 from public.matches
      where matches.id = messages.match_id
        and (auth.uid() = matches.user_a or auth.uid() = matches.user_b)
        and matches.ended_at is null
        and matches.expires_at > now()
    )
  );

create policy "Participants can send active match messages"
  on public.messages for insert
  with check (
    auth.uid() = sender_id
    and exists (
      select 1 from public.matches
      where matches.id = messages.match_id
        and (auth.uid() = matches.user_a or auth.uid() = matches.user_b)
        and matches.ended_at is null
        and matches.expires_at > now()
    )
  );

-- Reports are private to their reporter and immutable after submission.
create policy "Users can read their own reports"
  on public.reports for select
  using (auth.uid() = reporter_id);

create policy "Users can submit their own reports"
  on public.reports for insert
  with check (
    auth.uid() = reporter_id
    and exists (
      select 1 from public.matches
      where matches.id = reports.match_id
        and (auth.uid() = matches.user_a or auth.uid() = matches.user_b)
    )
  );

-- Restrict API roles to the operations needed by the product. SQL Editor and a
-- future SECURITY DEFINER matching function are unaffected by these grants.
revoke all on public.profiles, public.checkins, public.matches, public.messages, public.reports from anon;
revoke all on public.profiles, public.checkins, public.matches, public.messages, public.reports from authenticated;

grant select, insert on public.profiles to authenticated;
grant select, insert, update, delete on public.checkins to authenticated;
grant select on public.matches to authenticated;
grant update (ended_at) on public.matches to authenticated;
grant select, insert on public.messages to authenticated;
grant select, insert on public.reports to authenticated;
