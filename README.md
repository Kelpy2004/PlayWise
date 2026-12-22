<div align="center">

# PlayWise

Check a game before you buy it. Live prices, price history, deals, free games, tournaments and news in one place.

[![CI](https://github.com/Kelpy2004/PlayWise/actions/workflows/ci.yml/badge.svg)](https://github.com/Kelpy2004/PlayWise/actions/workflows/ci.yml)
[![Production check](https://github.com/Kelpy2004/PlayWise/actions/workflows/production-check.yml/badge.svg)](https://github.com/Kelpy2004/PlayWise/actions/workflows/production-check.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React_18-20232A?logo=react&logoColor=61DAFB)
![Express](https://img.shields.io/badge/Express_5-000000?logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)

[Live site](https://playwise-production.vercel.app/) | [Run it locally](#run-it-locally) | [Architecture](docs/ARCHITECTURE.md) | [Report a bug](https://github.com/Kelpy2004/PlayWise/issues/new/choose)

<img src="docs/screenshots/home.webp" alt="PlayWise home page with game search and the deal of the day" width="900">

</div>

## Why I built it

Buying a game usually means a store page, two deal trackers and an esports site open at once. You want to know if it's on sale, whether it was ever cheaper, and if anything is happening around it. PlayWise puts those answers on one page.

The API runs on a free plan and calls itself every ten minutes to stay awake. It can still be slow for a minute after an update.

## What it does

- Tracks the current price across stores and shows how it has moved, with a buy-now or wait signal based on that history.
- Emails you when a game drops in price or reaches a price you set. Every alert email has an unsubscribe link.
- Collects deals and free games from Steam, Epic, Xbox and Ubisoft.
- Lists live and upcoming tournaments from start.gg, FACEIT and PandaScore, with email reminders before they start.
- Pulls gaming news from Steam, Xbox, NVIDIA, Epic, Ubisoft and EA into one feed.
- Lets you search about 7,000 games, keep a wishlist, react to games and comment on game pages. An account page lists the wishlist and alerts, and lets people download or delete their data.
- Answers questions about games through an assistant backed by Gemini, with built-in replies when no key is set.
- Has a public read-only API, with a page at `/developers` where you can try each call.
- Supports email and password sign-in, plus Google, Microsoft and Apple once their keys are added.

## Screenshots

| Prices and buying signal | Deals by store |
|---|---|
| <img src="docs/screenshots/game-price.webp" alt="Store prices, price history and a buy now signal for Hades"> | <img src="docs/screenshots/deals.webp" alt="Steam deals with their discounts"> |

| Tournament finder | All games by rating and popularity |
|---|---|
| <img src="docs/screenshots/tournaments.webp" alt="Live and upcoming tournaments with source, date and region filters"> | <img src="docs/screenshots/all-games.webp" alt="Chart of games placed by rating and popularity"> |

## How it fits together

```mermaid
flowchart LR
  browser["React app<br/>on Vercel"] -- "/api/*" --> api["Express API<br/>on Render"]
  api --> db[("Postgres<br/>on Supabase")]
  api --> sources["IGDB, IsThereAnyDeal,<br/>store and news feeds,<br/>tournament APIs, Gemini"]
  jobs["Timed jobs in<br/>the API process"] --> db
  jobs --> sources
  jobs --> email["Alert emails<br/>through Brevo"]
```

A few choices I'd point a reviewer to:

- The app runs without a database. Routes fall back to an in-memory store, and the fast API tests use the same one.
- Session, password reset, OAuth and unsubscribe tokens each have their own audience, so a token made for one can't be used as another.
- A password reset link works only once, because it carries a fingerprint of the old password hash.
- The database tests build their schema from the real migrations, so CI fails if a migration and the code disagree.

The reasons behind these are in the [architecture notes](docs/ARCHITECTURE.md).

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 18, TypeScript, Vite, React Router, Tailwind, Framer Motion |
| Backend | Node 22, Express 5, Prisma, PostgreSQL, Zod, JWT, Helmet, pino |
| Data sources | IGDB, IsThereAnyDeal, CheapShark, store and news feeds, tournament APIs, Gemini |
| Testing | Vitest, Playwright, axe, Lighthouse, Supertest and a real Postgres |
| Hosting | Vercel, Render, Supabase, Brevo, Sentry, GitHub Actions |

## Run it locally

You need Node 22. A database and API keys are optional.

```bash
git clone https://github.com/Kelpy2004/PlayWise.git
cd PlayWise
npm install
npm --prefix backend install
cp backend/.env.example backend/.env    # Windows: copy backend\.env.example backend\.env
npm start
```

Open http://localhost:4000. With `DATABASE_URL` left empty the API runs in demo mode on an in-memory store, which is enough to click through every page.

To run against Postgres, set `DATABASE_URL` in `backend/.env`, then generate the Prisma client and apply the migrations:

```bash
npm --prefix backend run db:generate
npm --prefix backend run db:migrate
```

For frontend work with hot reload, run the two halves in separate terminals:

```bash
npm run dev:frontend
npm run dev:backend
```

All settings are listed in [Environment and deployment](docs/ENVIRONMENT.md).

## Tests

```bash
npm test                         # frontend tests
npm --prefix backend test        # API tests on the demo store, no network
npm --prefix backend run test:db # the same flows against a real Postgres
npm run test:e2e                 # clicks through the built site in Chrome, desktop and phone
npm run typecheck
npm run lint
```

`test:db` starts a throwaway Postgres on your machine and builds the schema from `prisma/migrations`. CI runs it against a Postgres service container. `test:e2e` uses the same throwaway database, blocks all outside calls, and also checks every page for accessibility problems. CI then runs Lighthouse on three pages. Every pull request has to pass all of these before it's merged.

## Project structure

```text
.
├── src/                    React frontend
├── api/                    Vercel function that builds game pages
├── backend/
│   ├── app.js              Express app, middleware and routes
│   ├── server.js           startup: database, jobs, listen
│   ├── routes/             one module per API area
│   ├── services/           user accounts, OAuth, email verification
│   ├── lib/                env, tokens, logging, database clients
│   ├── utils/              catalog, pricing, deals, news, tournaments, email
│   └── prisma/             schema and migrations
├── e2e/                    browser tests and the server they run on
├── docs/                   architecture, API, alerts and environment notes
└── .github/                CI, scheduled checks and issue templates
```

## Docs

- [Architecture](docs/ARCHITECTURE.md)
- [API overview](docs/API_OVERVIEW.md)
- [Alert emails](docs/NOTIFICATIONS.md)
- [Environment and deployment](docs/ENVIRONMENT.md)
- [Releases](https://github.com/Kelpy2004/PlayWise/releases)

## Contributing

Bug reports and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) covers the setup, branch names and checks. Please report security problems privately, as described in [SECURITY.md](SECURITY.md).

## License

The code is under the [MIT License](LICENSE). Game names, covers and store logos belong to their owners.

Built by [Aryan Katiyar](https://github.com/Kelpy2004).
