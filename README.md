# Reground

Reground is a private, cross-company peer-support space for people carrying the guilt, anxiety, and uncertainty that can remain after workplace layoffs. It is built for the people who stayed.

Rather than asking people to disclose their workplace experience where career stakes exist, Reground matches them with an anonymous peer from a different company for one short, session-scoped conversation.

## What it does

1. Sign in with an email magic link.
2. Choose a one-tap daily check-in: anxious, guilty, numb, angry/resentful, or holding on/okay.
3. Be paired with a peer from a different company domain. Reground first seeks a real peer in the same category, then broadens the category, and finally offers a clearly labelled simulated peer for the demo.
4. Have a short, anonymous chat. Sessions expire after two hours and can be ended or reported at any time.

Reground never presents a counterpart's email address or full company domain. It uses a masked label such as “Someone from a company ending in .io.” The product is peer support, not therapy or crisis care.

## Built with

- Next.js 14 App Router, React, TypeScript, and Tailwind CSS
- Supabase Auth (email magic links), Postgres, Row Level Security, and Realtime
- Postgres triggers, authenticated RPCs, advisory locks, and `pg_cron` for matching
- Vercel and Supabase free-tier deployment targets

There is deliberately no AI or LLM call in the running product. The simulated-peer replies are a small, transparent set of static supportive messages for demo use only.

## How we collaborated with Codex and GPT-5.6

Reground was built during OpenAI Build Week in collaboration with Codex and GPT-5.6. Codex accelerated the implementation work: scaffolding the Next.js application, shaping the Supabase schema and forward-only migrations, building the Realtime chat flow, and tightening loading, error, accessibility, and mobile states.

GPT-5.6 and Codex also supported rigorous engineering review: threat-modeling RLS policies and `SECURITY DEFINER` functions, identifying privacy risks around profile data and Realtime payloads, and producing a data-preserving hardening plan. Codex helped turn that plan into guarded RPCs for ending, reporting, and submitting per-participant feedback, plus deterministic matching and security verification guides.

The product decisions were intentional human choices: no public profiles, no usernames or avatars, no persistent DMs, no workplace-facing analytics, and no runtime AI. We chose anonymous cross-company matching because the absence of shared career stakes is the core of the experience; we chose explicit simulated-peer labeling so a demo fallback never impersonates a real person.

## Run locally

### Prerequisites

- Node.js 20 or later
- pnpm
- A Supabase project

Create `.env.local` from `.env.example` and supply browser-safe Supabase values:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
```

Install and start the app:

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000/login` and request a magic link. In Supabase Auth, add the local callback URL and your deployed callback URL to the allowed redirect list:

```text
http://localhost:3000/auth/callback
https://<your-domain>/auth/callback
```

## Database setup and verification

Apply the ordered, forward-only migrations and demo seed data to a disposable or staging Supabase project:

```bash
pnpm dlx supabase@latest link --project-ref <project-ref>
pnpm dlx supabase@latest db push --include-seed
```

Do not use a destructive database reset against production. The seed script creates six simulated peers with a waiting check-in for every category; these check-ins are intentionally reusable and are never presented as real peers.

Before handoff, run:

```bash
pnpm lint
pnpm build
```

For deterministic matching checks, see [docs/matching-tier-test.md](docs/matching-tier-test.md). For authorization and privacy checks, see [docs/security-verification.md](docs/security-verification.md).

## Architecture and safety

The application lives in `src/app`, reusable UI in `src/components`, Supabase helpers in `src/utils`, and database migrations in `supabase/migrations`. Every product table uses RLS. Chat and match reads are participant-scoped; direct client writes that could alter check-in history, reports, or session state are replaced with narrowly authorised database RPCs.

Messages are delivered through Supabase Realtime. A report immediately ends the reporting participant’s session while preserving the report as moderation evidence. Feedback is private and limited to one response per participant after a session ends or expires.
