alter table public.matches
  add column if not exists feedback_helpful boolean;

drop policy if exists "Participants can submit match feedback" on public.matches;
create policy "Participants can submit match feedback"
  on public.matches for update
  using (
    (auth.uid() = user_a or auth.uid() = user_b)
    and feedback_helpful is null
    and (ended_at is not null or expires_at <= now())
  )
  with check (
    (auth.uid() = user_a or auth.uid() = user_b)
    and feedback_helpful is not null
  );

grant update (feedback_helpful) on public.matches to authenticated;
