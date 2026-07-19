# Repository Guidelines

## Project Structure & Module Organization

Reground is a Next.js 14 App Router application. Pages and route handlers live in `src/app/`; authenticated routes are grouped under `src/app/(authenticated)/`. Reusable client components are in `src/components/`, while shared domain and Supabase helpers are in `src/utils/`. Global Tailwind styles are in `src/app/globals.css` and theme tokens in `tailwind.config.ts`.

Database work lives in `supabase/`: ordered, forward-only SQL migrations are in `supabase/migrations/`, local Supabase configuration is `supabase/config.toml`, and demo peer inventory is in `supabase/seed.sql`. Manual verification instructions are in `docs/`.

## Build, Test, and Development Commands

- `pnpm dev` — run the local Next.js app.
- `pnpm lint` — run Next.js ESLint checks.
- `pnpm build` — create a production build and validate TypeScript.
- `pnpm start` — serve a completed production build.
- `pnpm dlx supabase@latest db push --include-seed` — apply migrations and seed a linked **staging** project. Never use a destructive reset against production.

Run `pnpm lint` and `pnpm build` before handing off changes. There is no automated test suite yet; follow `docs/matching-tier-test.md` and `docs/security-verification.md` for database and multi-account verification.

## Coding Style & Naming Conventions

Use TypeScript, functional React components, and Tailwind utility classes. Follow the surrounding code: two-space indentation, semicolons, double-quoted imports/strings, and concise early returns for error states. Name React components in PascalCase (`ChatRoom`), functions and values in camelCase (`sendMessage`), and route folders by their URL segment. Keep client-only code behind `"use client"`; use the browser/server Supabase helpers appropriate to the execution environment.

## Database, Security & Configuration

Treat migrations as append-only after they are applied. Add a timestamped migration instead of editing historical SQL, and keep RLS, grants, and `SECURITY DEFINER` safeguards intact. Seed data must remain idempotent and must not consume seed check-ins.

Store local configuration only in `.env.local`; it is ignored by Git. The browser may use `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`; never commit or expose a service-role key. Do not render another participant's email or full company domain.

## Commit & Pull Request Guidelines

Use concise Conventional Commit-style subjects reflected in history, such as `feat: add minimal authenticated navbar` or `chore: establish Reground security baseline`. Keep commits scoped. Pull requests should state the user-visible change, note migration/seed impact, list verification commands and manual checks, link the issue when applicable, and include screenshots for UI changes.
