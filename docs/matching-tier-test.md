# Matching tier manual test

Run `supabase db push --include-seed` before testing. Confirm the latest migration
has been applied and that `public.matches` is enabled for Realtime.

## Tier 3 — one real account

1. Sign in as one account and open `/checkin`.
2. Select any category.
3. The app should reach `/waiting`, then redirect to `/chat/<match-id>`. The chat
   page should show a simulated-peer notice and the session countdown.
4. In Supabase Table Editor or SQL Editor, verify the latest match has `match_tier = 3`.
5. Verify the real check-in is `matched`, while the seed check-in used by the match remains `waiting`.

## Tier 1 — same category, different companies

Tier 3 is immediate by design, so the first real account cannot remain waiting in
the UI. Prepare the first account's waiting check-in in the SQL Editor, then use
the second account normally. This is an administrator-only test fixture: normal
application users can no longer change a check-in's status after insertion.

1. Create two real accounts with different email domains, and copy their profile IDs
   from `public.profiles`.
2. In SQL Editor, replace the placeholder and run. The check-in is inserted as
   `expired` first and then changed to `waiting`, so the after-insert trigger does
   not immediately give the first account a Tier 3 match:

   ```sql
   with prepared_checkin as (
     insert into public.checkins (user_id, category, status)
     values ('FIRST_PROFILE_UUID', 'anxious', 'expired')
     returning id
   )
   update public.checkins
   set status = 'waiting'
   where id = (select id from prepared_checkin);
   ```

3. Sign in as the second account, select **Anxious**, and let it redirect.
4. Verify the newest match has `match_tier = 1`, uses both real profile IDs, and both
   real check-ins have status `matched`.

## Tier 2 — different category, different companies

1. Use new real accounts with different email domains, or delete the tier 1 test rows.
2. In SQL Editor, prepare a different-category waiting check-in for the first account:

   ```sql
   with prepared_checkin as (
     insert into public.checkins (user_id, category, status)
     values ('FIRST_PROFILE_UUID', 'guilty', 'expired')
     returning id
   )
   update public.checkins
   set status = 'waiting'
   where id = (select id from prepared_checkin);
   ```

3. Sign in as the second account and select **Numb**.
4. Verify the newest match has `match_tier = 2`, uses both real profile IDs, and both
   real check-ins have status `matched`.

## Verification query

```sql
select
  matches.id,
  matches.match_tier,
  matches.user_a,
  matches.user_b,
  checkin_a.category as category_a,
  checkin_b.category as category_b,
  checkin_a.status as status_a,
  checkin_b.status as status_b
from public.matches as matches
join public.checkins as checkin_a on checkin_a.id = matches.checkin_a
join public.checkins as checkin_b on checkin_b.id = matches.checkin_b
order by matches.created_at desc
limit 10;
```
