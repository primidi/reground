-- Demo-only seed peers. Run after all migrations.
-- This script is safe to run more than once.

with seed_users (id, email, company_domain) as (
  values
    ('10000000-0000-0000-0000-000000000001'::uuid, 'peer@fakecorp.io', 'fakecorp.io'),
    ('10000000-0000-0000-0000-000000000002'::uuid, 'peer@northwind.co', 'northwind.co'),
    ('10000000-0000-0000-0000-000000000003'::uuid, 'peer@acme-labs.com', 'acme-labs.com'),
    ('10000000-0000-0000-0000-000000000004'::uuid, 'peer@solis.work', 'solis.work'),
    ('10000000-0000-0000-0000-000000000005'::uuid, 'peer@hearth.ai', 'hearth.ai'),
    ('10000000-0000-0000-0000-000000000006'::uuid, 'peer@orbitalsystems.net', 'orbitalsystems.net')
)
insert into auth.users (
  id, email, raw_user_meta_data
)
select
  id, email, '{"is_seed":true}'::jsonb
from seed_users
on conflict (id) do nothing;

with seed_users (id, email, company_domain) as (
  values
    ('10000000-0000-0000-0000-000000000001'::uuid, 'peer@fakecorp.io', 'fakecorp.io'),
    ('10000000-0000-0000-0000-000000000002'::uuid, 'peer@northwind.co', 'northwind.co'),
    ('10000000-0000-0000-0000-000000000003'::uuid, 'peer@acme-labs.com', 'acme-labs.com'),
    ('10000000-0000-0000-0000-000000000004'::uuid, 'peer@solis.work', 'solis.work'),
    ('10000000-0000-0000-0000-000000000005'::uuid, 'peer@hearth.ai', 'hearth.ai'),
    ('10000000-0000-0000-0000-000000000006'::uuid, 'peer@orbitalsystems.net', 'orbitalsystems.net')
)
insert into public.profiles (id, email, company_domain, is_seed)
select id, email, company_domain, true from seed_users
on conflict (id) do update set
  email = excluded.email,
  company_domain = excluded.company_domain,
  is_seed = true;

-- Seed check-ins use the table default status. The matching trigger explicitly
-- skips seed profiles, so these rows remain reusable fallback inventory.
insert into public.checkins (user_id, category)
select seed_profiles.id, categories.category
from public.profiles as seed_profiles
cross join (
  values
    ('anxious'), ('guilty'), ('numb'), ('angry_resentful'), ('holding_on_okay')
) as categories(category)
where seed_profiles.is_seed = true
  and seed_profiles.id in (
    '10000000-0000-0000-0000-000000000001'::uuid,
    '10000000-0000-0000-0000-000000000002'::uuid,
    '10000000-0000-0000-0000-000000000003'::uuid,
    '10000000-0000-0000-0000-000000000004'::uuid,
    '10000000-0000-0000-0000-000000000005'::uuid,
    '10000000-0000-0000-0000-000000000006'::uuid
  )
  and not exists (
    select 1 from public.checkins as existing
    where existing.user_id = seed_profiles.id
      and existing.category = categories.category
      and existing.status = 'waiting'
  );
