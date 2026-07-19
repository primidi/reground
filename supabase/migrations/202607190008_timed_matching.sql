-- Timed matching policy for Reground.
--
-- Real peers with the same category can match immediately. After two minutes,
-- a waiting real check-in can match another real check-in in any category only
-- when both check-ins have received the full Tier 1 window. After three
-- minutes, a seed peer is used as the final fallback.

create extension if not exists pg_cron;

create index if not exists checkins_waiting_age_idx
  on public.checkins (created_at, id)
  where status = 'waiting';

-- Private helper shared by the insert trigger, scheduled matcher, and the
-- user-initiated seed fallback RPC. It locks and revalidates each check-in so
-- a waiting check-in cannot be consumed twice.
create or replace function public.create_timed_match(
  p_requesting_checkin_id uuid,
  p_candidate_checkin_id uuid,
  p_match_tier integer
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  requesting record;
  candidate record;
  created_match_id uuid;
begin
  if p_match_tier not in (1, 2, 3) then
    raise exception 'Invalid match tier';
  end if;

  select
    checkin.id,
    checkin.user_id,
    checkin.category,
    checkin.status,
    profile.company_domain,
    profile.is_seed
  into requesting
  from public.checkins as checkin
  join public.profiles as profile on profile.id = checkin.user_id
  where checkin.id = p_requesting_checkin_id
  for update of checkin;

  if not found then
    raise exception 'Waiting real check-in not found';
  end if;

  if requesting.status <> 'waiting' or requesting.is_seed then
    raise exception 'Waiting real check-in not found';
  end if;

  select
    checkin.id,
    checkin.user_id,
    checkin.category,
    checkin.status,
    profile.company_domain,
    profile.is_seed
  into candidate
  from public.checkins as checkin
  join public.profiles as profile on profile.id = checkin.user_id
  where checkin.id = p_candidate_checkin_id
  for update of checkin;

  if not found then
    raise exception 'Waiting candidate check-in not found';
  end if;

  if candidate.status <> 'waiting' then
    raise exception 'Waiting candidate check-in not found';
  end if;

  if requesting.user_id = candidate.user_id
    or requesting.company_domain = candidate.company_domain then
    raise exception 'Candidate must be at another company';
  end if;

  if p_match_tier = 1
    and (candidate.is_seed or requesting.category <> candidate.category) then
    raise exception 'Invalid Tier 1 candidate';
  end if;

  if p_match_tier = 2 and candidate.is_seed then
    raise exception 'Invalid Tier 2 candidate';
  end if;

  if p_match_tier = 3 and not candidate.is_seed then
    raise exception 'Invalid Tier 3 candidate';
  end if;

  insert into public.matches (
    user_a,
    user_b,
    checkin_a,
    checkin_b,
    match_tier,
    expires_at
  ) values (
    requesting.user_id,
    candidate.user_id,
    requesting.id,
    candidate.id,
    p_match_tier,
    now() + interval '2 hours'
  )
  returning id into created_match_id;

  update public.checkins
  set status = 'matched'
  where id = requesting.id
    or (p_match_tier in (1, 2) and id = candidate.id);

  return created_match_id;
end;
$$;

-- A new real check-in may immediately make a Tier 1 same-category match. It
-- must not bypass the timed Tier 2 or Tier 3 windows.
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

  -- Seed rows are permanent fallback inventory, never matching requests.
  if requesting_is_seed then
    return new;
  end if;

  perform pg_advisory_xact_lock(81731420);

  select checkin.id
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
  for update of checkin;

  if found then
    perform public.create_timed_match(new.id, candidate.id, 1);
  end if;

  return new;
end;
$$;

-- Process all timed escalation paths. This is invoked by Supabase Cron and is
-- deliberately not callable by API roles.
create or replace function public.process_waiting_checkins()
returns integer
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  requesting record;
  candidate record;
  matches_created integer := 0;
begin
  perform pg_advisory_xact_lock(81731420);

  -- Tier 1 remains the highest priority for every waiting real check-in.
  loop
    select checkin.id, checkin.user_id, checkin.category, profile.company_domain
      into requesting
    from public.checkins as checkin
    join public.profiles as profile on profile.id = checkin.user_id
    where checkin.status = 'waiting'
      and profile.is_seed = false
      and exists (
        select 1
        from public.checkins as peer_checkin
        join public.profiles as peer_profile on peer_profile.id = peer_checkin.user_id
        where peer_checkin.status = 'waiting'
          and peer_checkin.user_id <> checkin.user_id
          and peer_checkin.category = checkin.category
          and peer_profile.is_seed = false
          and peer_profile.company_domain <> profile.company_domain
      )
    order by checkin.created_at asc, checkin.id asc
    limit 1
    for update of checkin;

    exit when not found;

    select peer_checkin.id
      into candidate
    from public.checkins as peer_checkin
    join public.profiles as peer_profile on peer_profile.id = peer_checkin.user_id
    where peer_checkin.status = 'waiting'
      and peer_checkin.user_id <> requesting.user_id
      and peer_checkin.category = requesting.category
      and peer_profile.is_seed = false
      and peer_profile.company_domain <> requesting.company_domain
    order by peer_checkin.created_at asc, peer_checkin.id asc
    limit 1
    for update of peer_checkin;

    exit when not found;
    perform public.create_timed_match(requesting.id, candidate.id, 1);
    matches_created := matches_created + 1;
  end loop;

  -- Tier 2 is only eligible after each person has had the complete Tier 1
  -- window, preserving the same-category opportunity for both participants.
  loop
    select checkin.id, checkin.user_id, checkin.category, profile.company_domain
      into requesting
    from public.checkins as checkin
    join public.profiles as profile on profile.id = checkin.user_id
    where checkin.status = 'waiting'
      and checkin.created_at <= now() - interval '2 minutes'
      and profile.is_seed = false
      and exists (
        select 1
        from public.checkins as peer_checkin
        join public.profiles as peer_profile on peer_profile.id = peer_checkin.user_id
        where peer_checkin.status = 'waiting'
          and peer_checkin.created_at <= now() - interval '2 minutes'
          and peer_checkin.user_id <> checkin.user_id
          and peer_profile.is_seed = false
          and peer_profile.company_domain <> profile.company_domain
      )
    order by checkin.created_at asc, checkin.id asc
    limit 1
    for update of checkin;

    exit when not found;

    select peer_checkin.id
      into candidate
    from public.checkins as peer_checkin
    join public.profiles as peer_profile on peer_profile.id = peer_checkin.user_id
    where peer_checkin.status = 'waiting'
      and peer_checkin.created_at <= now() - interval '2 minutes'
      and peer_checkin.user_id <> requesting.user_id
      and peer_profile.is_seed = false
      and peer_profile.company_domain <> requesting.company_domain
    order by peer_checkin.created_at asc, peer_checkin.id asc
    limit 1
    for update of peer_checkin;

    exit when not found;
    perform public.create_timed_match(requesting.id, candidate.id, 2);
    matches_created := matches_created + 1;
  end loop;

  -- Tier 3 is the final fallback after the full three-minute real-peer wait.
  loop
    select checkin.id, checkin.category, profile.company_domain
      into requesting
    from public.checkins as checkin
    join public.profiles as profile on profile.id = checkin.user_id
    where checkin.status = 'waiting'
      and checkin.created_at <= now() - interval '3 minutes'
      and profile.is_seed = false
    order by checkin.created_at asc, checkin.id asc
    limit 1
    for update of checkin;

    exit when not found;

    select seed_checkin.id
      into candidate
    from public.checkins as seed_checkin
    join public.profiles as seed_profile on seed_profile.id = seed_checkin.user_id
    where seed_checkin.status = 'waiting'
      and seed_profile.is_seed = true
      and seed_profile.company_domain <> requesting.company_domain
    order by
      case when seed_checkin.category = requesting.category then 0 else 1 end,
      seed_checkin.created_at asc,
      seed_checkin.id asc
    limit 1
    for update of seed_checkin;

    if not found then
      raise exception 'No seeded fallback check-in is available';
    end if;

    perform public.create_timed_match(requesting.id, candidate.id, 3);
    matches_created := matches_created + 1;
  end loop;

  return matches_created;
end;
$$;

-- A user may explicitly leave the real-peer wait and start a simulated demo
-- session. A concurrent real match wins if it was created first.
create or replace function public.match_with_seed_now(p_checkin_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  requesting record;
  seed_candidate record;
begin
  perform pg_advisory_xact_lock(81731420);

  select checkin.id, checkin.category, profile.company_domain, profile.is_seed
    into requesting
  from public.checkins as checkin
  join public.profiles as profile on profile.id = checkin.user_id
  where checkin.id = p_checkin_id
    and checkin.user_id = auth.uid()
    and checkin.status = 'waiting'
  for update of checkin;

  if not found then
    raise exception 'Waiting real check-in not found';
  end if;

  if requesting.is_seed then
    raise exception 'Waiting real check-in not found';
  end if;

  select seed_checkin.id
    into seed_candidate
  from public.checkins as seed_checkin
  join public.profiles as seed_profile on seed_profile.id = seed_checkin.user_id
  where seed_checkin.status = 'waiting'
    and seed_profile.is_seed = true
    and seed_profile.company_domain <> requesting.company_domain
  order by
    case when seed_checkin.category = requesting.category then 0 else 1 end,
    seed_checkin.created_at asc,
    seed_checkin.id asc
  limit 1
  for update of seed_checkin;

  if not found then
    raise exception 'No seeded fallback check-in is available';
  end if;

  return public.create_timed_match(p_checkin_id, seed_candidate.id, 3);
end;
$$;

revoke all on function public.create_timed_match(uuid, uuid, integer) from public, anon, authenticated, service_role;
revoke all on function public.process_waiting_checkins() from public, anon, authenticated, service_role;
revoke all on function public.match_with_seed_now(uuid) from public, anon, authenticated, service_role;
grant execute on function public.match_with_seed_now(uuid) to authenticated;

do $$
declare
  existing_job_id bigint;
begin
  select jobid
    into existing_job_id
  from cron.job
  where jobname = 'reground-process-waiting-checkins';

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;

  perform cron.schedule(
    'reground-process-waiting-checkins',
    '15 seconds',
    'select public.process_waiting_checkins();'
  );
end;
$$;
