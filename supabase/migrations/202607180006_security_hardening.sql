-- Security hardening for Reground. This is a forward-only migration that
-- preserves existing rows while removing unsafe client-controlled mutations.

-- Preserve support and moderation records by blocking deletions that would
-- cascade through an existing conversation.
alter table public.matches
  drop constraint if exists matches_user_a_fkey,
  drop constraint if exists matches_user_b_fkey,
  drop constraint if exists matches_checkin_a_fkey,
  drop constraint if exists matches_checkin_b_fkey,
  add constraint matches_user_a_fkey
    foreign key (user_a) references public.profiles(id) on delete restrict,
  add constraint matches_user_b_fkey
    foreign key (user_b) references public.profiles(id) on delete restrict,
  add constraint matches_checkin_a_fkey
    foreign key (checkin_a) references public.checkins(id) on delete restrict,
  add constraint matches_checkin_b_fkey
    foreign key (checkin_b) references public.checkins(id) on delete restrict;

alter table public.messages
  drop constraint if exists messages_match_id_fkey,
  drop constraint if exists messages_sender_id_fkey,
  add constraint messages_match_id_fkey
    foreign key (match_id) references public.matches(id) on delete restrict,
  add constraint messages_sender_id_fkey
    foreign key (sender_id) references public.profiles(id) on delete restrict;

alter table public.reports
  drop constraint if exists reports_match_id_fkey,
  drop constraint if exists reports_reporter_id_fkey,
  add constraint reports_match_id_fkey
    foreign key (match_id) references public.matches(id) on delete restrict,
  add constraint reports_reporter_id_fkey
    foreign key (reporter_id) references public.profiles(id) on delete restrict;

-- Correct existing real profiles from the authoritative Auth email. Seed
-- profiles deliberately retain their fixed demo identities.
update public.profiles as profile
set
  email = auth_user.email,
  company_domain = lower(split_part(auth_user.email, '@', 2))
from auth.users as auth_user
where profile.id = auth_user.id
  and profile.is_seed = false
  and auth_user.email is not null
  and (
    profile.email is distinct from auth_user.email
    or profile.company_domain is distinct from lower(split_part(auth_user.email, '@', 2))
  );

drop policy if exists "Users can create their own profile" on public.profiles;
create policy "Users can create an Auth-derived profile"
  on public.profiles for insert to authenticated
  with check (
    auth.uid() = id
    and is_seed = false
    and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    and company_domain = lower(split_part(coalesce(auth.jwt() ->> 'email', ''), '@', 2))
    and company_domain <> ''
  );

-- A client may create a check-in but may not control its lifecycle, timestamp,
-- identifier, or delete a row linked to a conversation.
drop policy if exists "Users can create their own checkins" on public.checkins;
create policy "Users can create new waiting checkins"
  on public.checkins for insert to authenticated
  with check (
    auth.uid() = user_id
    and status = 'waiting'
    and created_at = now()
  );

drop policy if exists "Users can update their own checkins" on public.checkins;
drop policy if exists "Users can delete their own checkins" on public.checkins;
revoke all on table public.checkins from public, anon, authenticated;
grant select on table public.checkins to authenticated;
grant insert (user_id, category) on table public.checkins to authenticated;

-- Clients can no longer mutate match rows directly. Ending a chat is scoped to
-- a dedicated RPC, and reports are written only by the atomic reporting RPC.
drop policy if exists "Participants can end active matches" on public.matches;
revoke update on table public.matches from public, anon, authenticated;
drop policy if exists "Users can submit their own reports" on public.reports;
revoke insert on table public.reports from public, anon, authenticated;

-- Do not allow API roles to create objects that could shadow names inside a
-- SECURITY DEFINER function.
revoke create on schema public from public, anon, authenticated;

create or replace function public.match_waiting_checkin()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  requesting_domain text;
  requesting_is_seed boolean;
  candidate record;
  selected_tier integer;
begin
  if new.status <> 'waiting' then
    return new;
  end if;

  select company_domain, is_seed
    into requesting_domain, requesting_is_seed
  from public.profiles
  where id = new.user_id;

  if requesting_domain is null then
    raise exception 'Cannot match a check-in without a profile';
  end if;

  -- Seed rows are fallback inventory, never matching requests.
  if requesting_is_seed then
    return new;
  end if;

  perform pg_advisory_xact_lock(81731420);

  -- Tier 1: a real peer, same category, at another company.
  select checkin.id, checkin.user_id
    into candidate
  from public.checkins as checkin
  join public.profiles as profile on profile.id = checkin.user_id
  where checkin.status = 'waiting'
    and checkin.user_id <> new.user_id
    and checkin.category = new.category
    and profile.is_seed = false
    and profile.company_domain <> requesting_domain
  order by checkin.created_at asc, checkin.id asc
  limit 1
  for update of checkin skip locked;

  if found then
    selected_tier := 1;
  else
    -- Tier 2: a real peer in any category, still at another company.
    select checkin.id, checkin.user_id
      into candidate
    from public.checkins as checkin
    join public.profiles as profile on profile.id = checkin.user_id
    where checkin.status = 'waiting'
      and checkin.user_id <> new.user_id
      and profile.is_seed = false
      and profile.company_domain <> requesting_domain
    order by checkin.created_at asc, checkin.id asc
    limit 1
    for update of checkin skip locked;

    if found then
      selected_tier := 2;
    else
      -- Tier 3: a seeded fallback. Prefer the same category, but accept any
      -- available seed so a demo always gets a match.
      select checkin.id, checkin.user_id
        into candidate
      from public.checkins as checkin
      join public.profiles as profile on profile.id = checkin.user_id
      where checkin.status = 'waiting'
        and profile.is_seed = true
        and profile.company_domain <> requesting_domain
      order by
        case when checkin.category = new.category then 0 else 1 end,
        checkin.created_at asc,
        checkin.id asc
      limit 1
      for update of checkin skip locked;

      if not found then
        raise exception 'No seeded fallback check-in is available';
      end if;

      selected_tier := 3;
    end if;
  end if;

  insert into public.matches (
    user_a,
    user_b,
    checkin_a,
    checkin_b,
    match_tier,
    expires_at
  ) values (
    new.user_id,
    candidate.user_id,
    new.id,
    candidate.id,
    selected_tier,
    now() + interval '2 hours'
  );

  update public.checkins
  set status = 'matched'
  where id = new.id
    or (selected_tier in (1, 2) and id = candidate.id);

  return new;
end;
$$;

-- The RPC return shape intentionally drops category, which requires replacing
-- rather than CREATE OR REPLACE in PostgreSQL.
drop function if exists public.get_match_chat_context(uuid);

create function public.get_match_chat_context(p_match_id uuid)
returns table (
  match_id uuid,
  match_tier integer,
  expires_at timestamptz,
  other_label text
)
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  current_match record;
  counterpart_domain text;
begin
  select
    matches.id,
    matches.user_a,
    matches.user_b,
    matches.match_tier,
    matches.expires_at
  into current_match
  from public.matches
  where matches.id = p_match_id
    and (auth.uid() = matches.user_a or auth.uid() = matches.user_b)
    and matches.ended_at is null
    and matches.expires_at > now();

  if not found then
    return;
  end if;

  if auth.uid() = current_match.user_a then
    select company_domain into counterpart_domain
    from public.profiles where id = current_match.user_b;
  else
    select company_domain into counterpart_domain
    from public.profiles where id = current_match.user_a;
  end if;

  return query
  select
    current_match.id,
    current_match.match_tier,
    current_match.expires_at,
    'Someone from a company ending in ' || case
      when counterpart_domain like '%.%' then '.' || split_part(reverse(counterpart_domain), '.', 1)
      else '.unknown'
    end;
end;
$$;

create or replace function public.send_seed_reply(p_match_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  current_match record;
  seed_sender_id uuid;
  real_checkin_id uuid;
  real_category text;
  replies text[];
  replies_sent integer;
  inserted_message_id uuid;
begin
  select
    matches.id,
    matches.user_a,
    matches.user_b,
    matches.checkin_a,
    matches.checkin_b,
    profile_a.is_seed as user_a_is_seed,
    profile_b.is_seed as user_b_is_seed
  into current_match
  from public.matches
  join public.profiles as profile_a on profile_a.id = matches.user_a
  join public.profiles as profile_b on profile_b.id = matches.user_b
  where matches.id = p_match_id
    and matches.match_tier = 3
    and (auth.uid() = matches.user_a or auth.uid() = matches.user_b)
    and matches.ended_at is null
    and matches.expires_at > now()
  for update of matches;

  if not found then
    raise exception 'Active seeded match not found';
  end if;

  if current_match.user_a_is_seed = current_match.user_b_is_seed then
    raise exception 'Seeded match must have exactly one seed participant';
  end if;

  if exists (select 1 from public.profiles where id = auth.uid() and is_seed = true) then
    raise exception 'Seed profiles cannot request a reply';
  end if;

  seed_sender_id := case
    when current_match.user_a_is_seed then current_match.user_a
    else current_match.user_b
  end;
  real_checkin_id := case
    when current_match.user_a_is_seed then current_match.checkin_b
    else current_match.checkin_a
  end;

  select category into real_category
  from public.checkins
  where id = real_checkin_id;

  replies := case real_category
    when 'anxious' then array[
      'You do not have to have the whole future figured out today.',
      'That feeling of waiting for the next change can be exhausting.',
      'You are not overreacting — uncertainty can take a real toll.',
      'Thanks for naming it. You do not have to carry it silently.'
    ]
    when 'guilty' then array[
      'Surviving something difficult can bring up a lot of mixed feelings.',
      'You can care about people who left and still make room for yourself.',
      'None of this is a measure of what you deserve.',
      'That guilt sounds heavy. You do not have to resolve it all tonight.'
    ]
    when 'numb' then array[
      'Numb can be a way of getting through more than your system can hold at once.',
      'You do not need to force a feeling right now.',
      'Even naming the numbness is a small form of care for yourself.',
      'It makes sense if work has taken more out of you than you realized.'
    ]
    when 'angry_resentful' then array[
      'Anger can be a signal that something important has felt disregarded.',
      'It is understandable to feel less trust after a disruption like this.',
      'You are allowed to notice what feels unfair without talking yourself out of it.',
      'There is room for the anger and for the part of you that wants steadiness.'
    ]
    when 'holding_on_okay' then array[
      'I am glad there is a little steadiness available to you today.',
      'Being okay for a moment does not erase what has been hard.',
      'It can be enough to take the next small step and leave the rest for later.',
      'Thanks for checking in with yourself instead of pushing straight past it.'
    ]
    else array['I am here with you for this moment.']
  end;

  select count(*)::integer into replies_sent
  from public.messages
  where match_id = p_match_id
    and sender_id = seed_sender_id;

  if replies_sent >= cardinality(replies) then
    return null;
  end if;

  insert into public.messages (match_id, sender_id, content)
  values (p_match_id, seed_sender_id, replies[replies_sent + 1])
  returning id into inserted_message_id;

  return inserted_message_id;
end;
$$;

create or replace function public.report_and_end_match(
  p_match_id uuid,
  p_reason text default 'Reported from chat'
)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  active_match_id uuid;
begin
  select id into active_match_id
  from public.matches
  where id = p_match_id
    and (auth.uid() = user_a or auth.uid() = user_b)
    and ended_at is null
    and expires_at > now()
  for update;

  if not found then
    raise exception 'Active match not found';
  end if;

  insert into public.reports (match_id, reporter_id, reason)
  values (active_match_id, auth.uid(), left(coalesce(nullif(btrim(p_reason), ''), 'Reported from chat'), 1000));

  update public.matches
  set ended_at = now()
  where id = active_match_id;
end;
$$;

create or replace function public.end_match(p_match_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  active_match_id uuid;
begin
  select id into active_match_id
  from public.matches
  where id = p_match_id
    and (auth.uid() = user_a or auth.uid() = user_b)
    and ended_at is null
    and expires_at > now()
  for update;

  if not found then
    raise exception 'Active match not found';
  end if;

  update public.matches
  set ended_at = now()
  where id = active_match_id;
end;
$$;

revoke all on function public.match_waiting_checkin() from public, anon, authenticated, service_role;
revoke all on function public.get_match_chat_context(uuid) from public, anon, authenticated, service_role;
revoke all on function public.send_seed_reply(uuid) from public, anon, authenticated, service_role;
revoke all on function public.report_and_end_match(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.end_match(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_match_chat_context(uuid) to authenticated;
grant execute on function public.send_seed_reply(uuid) to authenticated;
grant execute on function public.report_and_end_match(uuid, text) to authenticated;
grant execute on function public.end_match(uuid) to authenticated;
