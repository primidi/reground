-- Chat-only helpers. These functions expose no email or company-domain data.

create or replace function public.get_match_chat_context(p_match_id uuid)
returns table (
  match_id uuid,
  match_tier integer,
  expires_at timestamptz,
  other_label text,
  category text
)
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  current_match record;
  counterpart_domain text;
  real_checkin_id uuid;
begin
  select
    matches.id,
    matches.user_a,
    matches.user_b,
    matches.checkin_a,
    matches.checkin_b,
    matches.match_tier,
    matches.expires_at,
    profile_a.is_seed as user_a_is_seed,
    profile_b.is_seed as user_b_is_seed
  into current_match
  from public.matches
  join public.profiles as profile_a on profile_a.id = matches.user_a
  join public.profiles as profile_b on profile_b.id = matches.user_b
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

  real_checkin_id := case
    when current_match.user_a_is_seed then current_match.checkin_b
    else current_match.checkin_a
  end;

  return query
  select
    current_match.id,
    current_match.match_tier,
    current_match.expires_at,
    'Someone from a company ending in ' || case
      when counterpart_domain like '%.%' then '.' || split_part(reverse(counterpart_domain), '.', 1)
      else '.unknown'
    end,
    checkins.category
  from public.checkins
  where checkins.id = real_checkin_id;
end;
$$;

create or replace function public.send_seed_reply(p_match_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_catalog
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

  -- There are four distinct scripts per category. Stop after the final line so
  -- a simulated peer never repeats itself within the same session.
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
set search_path = public, pg_catalog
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

revoke all on function public.get_match_chat_context(uuid) from public;
revoke all on function public.send_seed_reply(uuid) from public;
revoke all on function public.report_and_end_match(uuid, text) from public;
grant execute on function public.get_match_chat_context(uuid) to authenticated;
grant execute on function public.send_seed_reply(uuid) to authenticated;
grant execute on function public.report_and_end_match(uuid, text) to authenticated;

alter table public.messages replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    execute 'alter publication supabase_realtime add table public.messages';
  end if;
end;
$$;
