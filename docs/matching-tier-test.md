# Timed matching manual test

Apply all migrations, including `202607190008_timed_matching.sql`, then run
`supabase db push --include-seed`. Confirm the `reground-process-waiting-checkins`
Cron job is active and that `public.matches` is enabled for Realtime.

The production policy is:

- 0–2 minutes: Tier 1 only — same category, real peer, another company.
- 2–3 minutes: Tier 2 also allowed — any category, real peer, another company;
  both people must have waited two minutes.
- At 3 minutes: Tier 3 simulated-peer fallback.

Normal app users cannot prepare waiting fixtures. The fixture SQL below is for
the SQL Editor as an administrator only.

## Tier 1 — immediate same category

1. Create two real accounts with different email domains and copy their profile IDs.
2. Prepare Account A without invoking the insert trigger:

   ```sql
   with prepared_checkin as (
     insert into public.checkins (user_id, category, status)
     values ('ACCOUNT_A_PROFILE_UUID', 'anxious', 'expired')
     returning id
   )
   update public.checkins
   set status = 'waiting'
   where id = (select id from prepared_checkin);
   ```

3. Sign in as Account B and select **Anxious**.
4. Verify that B reaches `/waiting?checkinId=…` and immediately redirects to a
   Tier 1 chat. Both real check-ins must be `matched`.

## Tier 2 — after both Tier 1 windows

1. Use two new real accounts with different domains.
2. In SQL Editor, stage one check-in per account in different categories. Both
   must have a `created_at` older than two minutes and be inserted as `expired`
   before being changed to `waiting`:

   ```sql
   with prepared_checkins as (
     insert into public.checkins (user_id, category, status, created_at)
     values
       ('ACCOUNT_A_PROFILE_UUID', 'guilty', 'expired', now() - interval '2 minutes 5 seconds'),
       ('ACCOUNT_B_PROFILE_UUID', 'numb', 'expired', now() - interval '2 minutes 5 seconds')
     returning id
   )
   update public.checkins
   set status = 'waiting'
   where id in (select id from prepared_checkins);
   ```

3. Run the scheduled matcher once as an administrator instead of waiting for its
   next 15-second run:

   ```sql
   select public.process_waiting_checkins();
   ```

4. Verify the newest match is Tier 2 and both real check-ins are `matched`.

## Tier 3 — three-minute fallback

1. Use a new real account with no eligible real peer.
2. Stage one old waiting check-in:

   ```sql
   with prepared_checkin as (
     insert into public.checkins (user_id, category, status, created_at)
     values (
       'REAL_PROFILE_UUID',
       'anxious',
       'expired',
       now() - interval '3 minutes 5 seconds'
     )
     returning id
   )
   update public.checkins
   set status = 'waiting'
   where id = (select id from prepared_checkin);
   ```

3. Run:

   ```sql
   select public.process_waiting_checkins();
   ```

4. Verify a Tier 3 match, the real check-in is `matched`, and the seed check-in
   remains `waiting`.

## Optional demo peer

1. Sign in as a new real account with no same-category real peer.
2. Submit a check-in and confirm the waiting page displays the Tier 1 countdown.
3. Select **Connect with a demo peer now**.
4. Confirm a Tier 3 chat opens immediately and its simulated-peer notice appears.

## Verification queries

```sql
select
  match.id,
  match.match_tier,
  match.created_at,
  match.expires_at - match.created_at as session_length,
  checkin_a.category as category_a,
  checkin_b.category as category_b,
  checkin_a.status as status_a,
  checkin_b.status as status_b,
  profile_a.company_domain as domain_a,
  profile_b.company_domain as domain_b
from public.matches as match
join public.checkins as checkin_a on checkin_a.id = match.checkin_a
join public.checkins as checkin_b on checkin_b.id = match.checkin_b
join public.profiles as profile_a on profile_a.id = match.user_a
join public.profiles as profile_b on profile_b.id = match.user_b
order by match.created_at desc
limit 20;
```

The following queries should return zero rows:

```sql
-- Same-company matches are never allowed.
select match.id
from public.matches as match
join public.profiles as profile_a on profile_a.id = match.user_a
join public.profiles as profile_b on profile_b.id = match.user_b
where profile_a.company_domain = profile_b.company_domain;

-- A real check-in cannot be used by multiple matches.
with match_checkins as (
  select checkin_a as checkin_id from public.matches
  union all
  select checkin_b as checkin_id from public.matches
)
select match_checkins.checkin_id
from match_checkins
join public.checkins as checkin on checkin.id = match_checkins.checkin_id
join public.profiles as profile on profile.id = checkin.user_id
where not profile.is_seed
group by match_checkins.checkin_id
having count(*) > 1;
```
