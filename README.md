# Copa Junge Platform — Open-Source CS2 Amateur Tournament & League System

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Copa Junge Platform** is the open-source codebase powering [copajunge.games](https://www.copajunge.games), a non-profit, community-driven web platform for managing and visualizing amateur **Counter-Strike 2 (CS2)** tournaments and leagues.

Built for grassroots esports communities (currently serving 50+ active players in Copa Junge Season 7), the project is being generalized after CJ7 so any amateur CS2 community can self-host and run their own cups and leagues with broadcast-grade stats and engagement tools at zero cost.

## Current Features

- **Standings, Playoffs & Match Hub:** Automated group tables, official tie-breakers, BO2/BO3 playoff brackets, schedules, and scoreboard syncing via the **FACEIT Data API**.
- **Global & Player Stats (StatsCJ):** Real-time leaderboards, K/D, ADR, HS%, clutches, map distribution, 7x24 activity heatmaps, player profiles, and match clip indexing.
- **Tactical Scout & Draft Simulator:** Weighted pot-based draft room, player archetypes, opening duels, rivalries, and map-pool planning.
- **Fantasy League ("Pastola"):** Dynamic player pricing, market lock windows, captain multipliers, eliminations, and auditable SQL round settlement.
- **Community Engagement:** Pick'ems with deadlines and leaderboards, community polls, raffles, and shareable season recaps (Wrapped / Rewind).
- **Accounts, Admin & Support:** Supabase Auth, FACEIT account linking (OAuth2 + PKCE), admin panel, and support ticket flow.

## Tech Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Radix UI / shadcn, Lucide Icons, Sonner
- **Backend & Database:** Supabase (PostgreSQL, SQL migrations, RPCs, Auth, Storage) & Vercel Serverless Functions / Cron Jobs
- **Integrations & Quality:** FACEIT Data API, Sentry, Playwright E2E, Node built-in test runner

## Local Development

1. Copy `.env.example` to `.env.local` and configure your Supabase and FACEIT credentials.
2. Install dependencies and start the development server:

```bash
npm install
npm run dev
```

3. Run automated checks:

```bash
npm run typecheck
node --test tests/cj7-match-results.test.mjs tests/pickem-results.test.mjs tests/cj7-faceit-api.test.mjs tests/polls-admin-security.test.mjs
```

## Open-Source Roadmap (Post-CJ7)

- Decouple Copa Junge 7 configs into multi-tournament creation & organizer onboarding flows.
- Package reproducible Supabase database bootstrap scripts and self-hosting docs.
- Expand automated test coverage across tournament settlement, FACEIT ingestion, and E2E flows.

## License

Released under the [MIT License](LICENSE).
