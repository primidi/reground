-- Per-participant feedback replaces the legacy matches.feedback_helpful field.

create table if not exists public.match_feedback (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete restrict,
  helpful boolean not null,
  created_at timestamptz not null default now(),
  constraint match_feedback_one_response_per_user unique (match_id, user_id)
);

create index if not exists match_feedback_user_match_idx
  on public.match_feedback (user_id, match_id);

alter table public.match_feedback enable row level security;
revoke all on table public.match_feedback from public, anon, authenticated;
grant select on table public.match_feedback to authenticated;

create policy "Users can read their own match feedback"
  on public.match_feedback for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Participants can submit match feedback" on public.matches;
revoke update (feedback_helpful) on table public.matches from public, anon, authenticated;

create or replace function public.submit_match_feedback(
  p_match_id uuid,
  p_helpful boolean
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  eligible_match_id uuid;
begin
  select id into eligible_match_id
  from public.matches
  where id = p_match_id
    and (auth.uid() = user_a or auth.uid() = user_b)
    and (ended_at is not null or expires_at <= now())
  for update;

  if not found then
    raise exception 'Ended or expired match not found';
  end if;

  insert into public.match_feedback (match_id, user_id, helpful)
  values (eligible_match_id, auth.uid(), p_helpful)
  on conflict (match_id, user_id) do nothing;

  return found;
end;
$$;

revoke all on function public.submit_match_feedback(uuid, boolean) from public, anon, authenticated, service_role;
grant execute on function public.submit_match_feedback(uuid, boolean) to authenticated;
