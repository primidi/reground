# Security remediation verification

Run these checks in a disposable Supabase project before applying the migrations
to the production project. Do not use `supabase db reset` against production.

## Preflight snapshot

Record table counts, seed status, and potential historical anomalies:

```sql
select 'profiles' as table_name, count(*) from public.profiles
union all select 'checkins', count(*) from public.checkins
union all select 'matches', count(*) from public.matches
union all select 'messages', count(*) from public.messages
union all select 'reports', count(*) from public.reports
union all select 'legacy_feedback', count(*) from public.matches where feedback_helpful is not null;

select category, status, count(*)
from public.checkins
where user_id in (select id from public.profiles where is_seed)
group by category, status
order by category, status;

select checkin_id, count(*) as match_references
from (
  select checkin_a as checkin_id from public.matches
  union all
  select checkin_b from public.matches
) as references_by_checkin
group by checkin_id
having count(*) > 1;
```

## Permission checks

With two normal authenticated accounts, verify through the browser client or a
temporary API script that all of these fail:

- Insert a profile with an email or company domain different from the JWT email.
- Insert a check-in with `status`, `created_at`, or `id` supplied by the client.
- Update or delete any check-in.
- Insert directly into `reports`.
- Update `matches`, including `ended_at` and legacy `feedback_helpful`.
- Execute privileged RPCs without an authenticated session.

Verify that `end_match`, `report_and_end_match`, and
`submit_match_feedback` succeed only for an eligible participant. Each
participant must be able to save exactly one private feedback response after the
session ends or expires.

## Matching and Realtime checks

1. Run the seed script on a clean project. Confirm 30 waiting seed check-ins and
   no newly created match with two seed profiles.
2. Run the Tier 1, Tier 2, and Tier 3 scenarios in `matching-tier-test.md`.
3. Confirm a matched check-in cannot be changed back to `waiting` by a normal
   user and cannot be referenced by a second match.
4. Subscribe as each participant and as an unrelated account. Only participants
   should receive the match and message events.
5. Call `get_match_chat_context` as a participant and confirm it returns only
   `match_id`, `match_tier`, `expires_at`, and `other_label`.

## Live Supabase checks

```sql
select has_schema_privilege('authenticated', 'public', 'CREATE') as authenticated_can_create_public;

select routine_name, grantee, privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name in (
    'get_match_chat_context',
    'send_seed_reply',
    'report_and_end_match',
    'end_match',
    'submit_match_feedback'
  )
order by routine_name, grantee;

select tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public'
  and tablename in ('matches', 'messages');
```
