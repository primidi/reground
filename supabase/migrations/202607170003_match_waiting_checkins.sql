-- Match each new waiting check-in immediately, in the required priority order.
-- A transaction-scoped advisory lock keeps two concurrent inserts from choosing the
-- same waiting peer before either check-in has been marked as matched.

create or replace function public.match_waiting_checkin()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  requesting_domain text;
  candidate record;
  selected_tier integer;
begin
  if new.status <> 'waiting' then
    return new;
  end if;

  select company_domain
    into requesting_domain
  from public.profiles
  where id = new.user_id;

  if requesting_domain is null then
    raise exception 'Cannot match a check-in without a profile';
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

  -- Seed check-ins are intentionally never consumed. A real candidate and the
  -- requesting check-in are both removed from the waiting pool.
  update public.checkins
  set status = 'matched'
  where id = new.id
    or (selected_tier in (1, 2) and id = candidate.id);

  return new;
end;
$$;

revoke all on function public.match_waiting_checkin() from public;

drop trigger if exists match_waiting_checkin_after_insert on public.checkins;
create trigger match_waiting_checkin_after_insert
  after insert on public.checkins
  for each row
  execute function public.match_waiting_checkin();

-- Realtime must publish matches. RLS on public.matches still determines which
-- inserts each connected client can receive.
alter table public.matches replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'matches'
  ) then
    execute 'alter publication supabase_realtime add table public.matches';
  end if;
end;
$$;
