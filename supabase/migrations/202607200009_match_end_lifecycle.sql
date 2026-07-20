-- Expose an opaque lifecycle state so a participant can recover gracefully
-- when a shared chat ends while their tab is offline or backgrounded.
create or replace function public.get_match_session_state(p_match_id uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  session_state text;
begin
  select case
    when matches.ended_at is not null then 'ended'
    when matches.expires_at <= now() then 'expired'
    else 'active'
  end
  into session_state
  from public.matches
  where matches.id = p_match_id
    and (auth.uid() = matches.user_a or auth.uid() = matches.user_b);

  return session_state;
end;
$$;

revoke all on function public.get_match_session_state(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.get_match_session_state(uuid) to authenticated;
