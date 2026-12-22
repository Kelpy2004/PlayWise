<div align="center">

# PlayWise

One place to check a game before you buy it: live prices, price history, deals, free games, tournaments and news.

[![Live Demo](https://img.shields.io/badge/Live-playwise--production.vercel.app-00C853?style=for-the-badge)](https://playwise-production.vercel.app/)
[![CI](https://github.com/Kelpy2004/PlayWise/actions/workflows/ci.yml/badge.svg)](https://github.com/Kelpy2004/PlayWise/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB)
![Express](https://img.shields.io/badge/Express_5-000000?style=flat&logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat&logo=postgresql&logoColor=white)

</div>

## Why I built it

Buying a game usually means a store page, two deal trackers and an esports site open at once. You want to know if it's on sale, whether it was ever cheaper, and if anything is happening around it. PlayWise puts those answers on one page.

## What it does

- Tracks the current price across stores and shows how it has moved, with a buy-now or wait signal based on that history.
- Emails you when a game drops to a price you set.
- Collects deals and free games from Steam, Epic, Xbox and Ubisoft.
- Lists upcoming tournaments from start.gg, FACEIT and PandaScore, with email reminders before they start.
- Pulls gaming news into one feed.
- Lets you keep a wishlist, react to games and comment on game pages.
- Answers questions about games through an assistant backed by Gemini, with built-in replies when no key is set.
- Supports email and password sign-in plus Google, Microsoft and Apple.

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 18, TypeScript, Vite, React Router, Tailwind, Framer Motion, Sentry |
| Backend | Node 22, Express 5, Prisma, PostgreSQL, Zod, JWT, Nodemailer, Helmet, pino |
| Data sources | IGDB catalog, IsThereAnyDeal and CheapShark prices, store feeds, tournament APIs, Gemini |
| Testing | Vitest and Supertest, with real Postgres tests that run from the migrations |
| Deploy | Vercel for the frontend, Render for the API, Supabase Postgres |

## Run it locally

You need Node 22. A database is optional.

```bash
npm install
npm --prefix backend install
cp backend/.env.example backend/.env    # Windows: copy backend\.env.example backend\.env
npm start
```

Open http://localhost:4000. With `DATABASE_URL` left empty the API runs in demo mode on an in-memory store, which is enough to click through every page.

To run against Postgres, set `DATABASE_URL` in `backend/.env` and apply the migrations:

```bash
npm --prefix backend run db:migrate
```

For frontend work with hot reload, run the two halves separately:

```bash
npm run dev:frontend
npm run dev:backend
```

## Tests

```bash
npm --prefix backend test        # API tests on the demo store, no network
npm --prefix backend run test:db # the same flows against a real Postgres
```

`test:db` starts a throwaway Postgres on your machine and builds the schema from `prisma/migrations`. CI runs it against a Postgres service container.

## Project structure

```text
.
├── src/                    React frontend
├── backend/
│   ├── app.js              Express app, middleware and routes
│   ├── server.js           startup: database, jobs, listen
│   ├── routes/             one module per API area
│   ├── services/           user accounts, OAuth, email verification
│   ├── lib/                env, tokens, logging, database clients
│   ├── utils/              catalog, pricing, deals, news, tournaments, email
│   └── prisma/             schema and migrations
└── docs/                   architecture, API and environment notes
```

## Docs

- [Architecture](docs/ARCHITECTURE.md)
- [API overview](docs/API_OVERVIEW.md)
- [Environment and deployment](docs/ENVIRONMENT.md)

---

<div align="center">
<sub>Built by <a href="https://github.com/Kelpy2004">Aryan Katiyar</a></sub>
</div>
