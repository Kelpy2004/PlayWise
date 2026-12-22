# Architecture

## Overview

```text
Browser (React SPA on Vercel)
  |  /api/* is rewritten to the API host
  v
Express API on Render
  |-- Postgres on Supabase (Prisma and pg)
  |-- background jobs in the same process
  '-- third-party APIs: IGDB, IsThereAnyDeal, store feeds, tournament APIs, Gemini, email
```

The frontend handles discovery, game pages, the wishlist, auth screens and the assistant UI. The backend owns validation, persistence, auth, catalog sync, pricing, tournament discovery, notifications and monitoring. Third-party keys only live on the backend.

## Frontend

- `src/pages` holds route-level screens. Heavy pages such as the game page are lazy-loaded.
- `src/context` holds app-wide state: session, theme and the app shell.
- `src/lib` holds the API client and data helpers.
- `src/data/gameLibrary.json` is the curated list of featured and open-source games. It ships as its own chunk, so only the pages that read it download it.
- `api/game-page.ts` is a small Vercel function that builds the first HTML of a game page, with the title, text, link preview tags and the game's data already in it. The app then takes over without asking for the game again. Vercel keeps the result for ten minutes.
- The build writes a separate HTML file for each fixed page, such as `/deals`, using the titles in `src/lib/pageMeta.ts`.
- `src/lib/sizedImage.ts` asks for pictures at the size the page needs. Epic and Microsoft resize their own. Steam event art and NVIDIA blog pictures go through Vercel's resizer, with the allowed hosts and width set in `vercel.json`. If it refuses a picture, the page loads the original.

## Backend

- `backend/server.js` only boots the process: it connects the database, starts jobs and listens.
- `backend/app.js` builds the Express app: security headers, CORS, rate limits, logging, routes and the error handler. Tests import it directly without starting a server.
- `backend/routes` has one module per API area. Routes parse input and shape responses.
- `backend/services` holds account logic shared by several routes: user accounts, OAuth and email verification.
- `backend/lib` holds the env schema, token helpers, logging and database clients.
- `backend/utils` holds the product services: catalog, pricing, deals, news, tournaments, email and jobs.

## Data

Postgres stores users and provider accounts, games, comments and reactions, favorites, price history and timing snapshots, price alerts, deals and deal subscriptions, tournaments and their subscriptions, newsletter subscribers and a log of sent notifications.

The schema is managed by Prisma migrations in `backend/prisma/migrations`. Most reads and writes go through Prisma. Account queries use plain `pg` through `backend/lib/postgres.js`, because those flows need explicit transactions and compare-and-set updates.

Prices are stored as floats. They come from third-party APIs as display values and are never summed or charged, so the rounding a float can introduce has no effect.

## Price signal

The buy, wait or watch call on a game page comes from a set of rules in `backend/utils/priceIntelligence.js`. They look at how close the price is to its lowest, how often the game goes on sale and how long ago the last sale was.

`npm --prefix backend run prices:backtest` replays the stored price history week by week and checks each call against what happened in the next 30 days. A drop counts when the lowest price falls by at least 10%. On 2026-12-22, over 92 games and 367 checks:

| Call | A lower price followed |
| --- | --- |
| Buy now | 11% of 108 checks |
| Wait for a drop | 79% of 160 checks |
| Watch closely | 56% of 89 checks |
| Fair price | 50% of 10 checks |

The same script trains a small logistic regression on the same history. On later dates it had not seen, it was right 80% of the time and the rules 77%. That is too close to call with 128 checks, so the site keeps the rules, which can also explain themselves. The checks overlap in time and cover about ten months, so the numbers are a guide and will move as more history comes in.

## Demo mode

When `DATABASE_URL` is empty, routes fall back to an in-memory store in `backend/utils/runtimeStore.js`, which is saved to `backend/data/runtime-store.json` between restarts. This lets anyone run the app without a database. Alert emails and unsubscribing are the parts that need one. Tests use the same store, with disk persistence turned off.

## Auth

- Passwords are hashed with bcrypt (12 rounds).
- Sessions are JWTs signed with `JWT_SECRET`. Each token type has its own audience (session, password reset, OAuth state, unsubscribe), so a token issued for one purpose is rejected everywhere else.
- A password reset link carries a fingerprint of the current password hash. Once the password changes the fingerprint no longer matches, so each link works only once. The update itself is a compare-and-set on the old hash.
- OAuth state is a short-lived signed token, which protects the callback from forged requests.
- An OAuth sign-in only links to an existing account when the provider says the email is verified. Microsoft does not guarantee that for every account type, so Microsoft emails are never used for linking.
- Admin rights come only from `ADMIN_EMAILS` or `ADMIN_SETUP_CODE` at sign-up.
- The frontend keeps the session token in `localStorage`. A strict Content Security Policy blocks third-party and inline scripts, which limits what an injected script could reach.

## Caching

API answers are `no-store` unless a route calls `allowCdnCopy` from `backend/lib/http.js`. The public lists and game pages do. Vercel then keeps a copy, serves it straight away and refreshes it in the background, so most visits don't wait for Render. Built files under `/assets` have the content hash in their name and are cached for a year.

## Background jobs

Price alerts, tournament reminders, deal refreshes and news warm-up run on timers inside the API process. This works because the API runs as a single instance. Running more than one instance would send duplicate emails, and the jobs would need a lock or a separate worker first.

## Security

- Helmet sets security headers, including a Content Security Policy. `vercel.json` sends the same policy for the static frontend.
- CORS only allows `APP_ORIGIN`, `CORS_ORIGINS` and localhost in development.
- Login, registration, password reset and the assistant have their own tighter rate limits on top of the global one.
- Logs redact authorization headers and cookies.
- `/api/health` only reports whether the API and database are up. Integration status and analytics need an admin token.

## External services

- Game catalog: IGDB.
- Prices and price history: IsThereAnyDeal, with CheapShark as a fallback.
- Deals and free games: Steam, Epic Games Store, Xbox and Ubisoft feeds.
- Tournaments: start.gg, FACEIT and PandaScore.
- Assistant: Gemini, with built-in answers when no key is set or the call fails.
- Email: Brevo over HTTPS, or any SMTP provider.
- Monitoring: Sentry.
