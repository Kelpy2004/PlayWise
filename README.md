<div align="center">

# 🎮 PlayWise

**One tab for everything you check before buying a game — live prices, deal history, "will it run?", wishlist, and tournaments.**

[![Live Demo](https://img.shields.io/badge/▶_Live-playwise--production.vercel.app-00C853?style=for-the-badge)](https://playwise-production.vercel.app/)
&nbsp;
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB)
![Express](https://img.shields.io/badge/Express_5-000000?style=flat&logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat&logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat&logo=postgresql&logoColor=white)

</div>

<!-- ⬇️ Record a 10-second screen capture of a game page (price → "will it run?" → add to wishlist), save it as docs/demo.gif, and uncomment the line below. A demo GIF at the top is the single biggest upgrade this README can get. -->
<!-- ![PlayWise demo](docs/demo.gif) -->

## Why it exists

Buying a game means tab-hopping: *Is it on sale? Was it ever cheaper? Will it run on my laptop? Is there a tournament for it?* You end up with a store page, a specs page, two deal trackers, and an events site open at once.

**PlayWise answers all of that on one page**, so you can decide in seconds instead of minutes.

## What it does

- 💸 **Price tracking + history** — current price plus how it's moved over time, so you know whether to buy now or wait.
- 🔔 **Price & deal alerts** — set a target, get an email the moment a game drops.
- 🖥️ **"Will it run?"** — check a game against your laptop or custom-rig specs before you spend.
- 🏆 **Tournament finder** — surfaces registration for games you follow and links to the official sign-up (start.gg).
- ❤️ **Wishlist + community** — save games, react, and leave comments on game pages.
- 📬 **Notifications** — account, price, tournament, and newsletter emails, handled server-side.

## Tech stack

| Layer | Tools |
|---|---|
| **Frontend** | React 18 · TypeScript · Vite · React Router · Tailwind · Framer Motion · Sentry |
| **Backend** | Node · Express 5 · Prisma · PostgreSQL · JWT + Google OAuth · Zod · Nodemailer · Helmet · rate-limiting · pino |
| **Data & services** | IGDB / RAWG-style catalog · CheapShark / ITAD-style pricing · start.gg tournaments · Gemini assistant · Sentry monitoring |
| **Deploy** | Vercel (web) · Node host (API) · Docker Compose for local full-stack |

## Run it locally

**Prerequisites:** Node 20+ and PostgreSQL (or just `docker compose up -d`).

```bash
# 1 — install
npm install
npm --prefix backend install

# 2 — configure the backend
cp backend/.env.example backend/.env      # Windows: copy backend\.env.example backend\.env

# 3 — set up the database
npm --prefix backend run db:push

# 4 — run everything (build + API)
npm start
```

Prefer running the two halves separately in dev:

```bash
npm run dev:frontend      # Vite dev server
npm run dev:backend       # Express API with nodemon
```

## Project structure

```text
.
├── src/                 # React + TypeScript frontend
├── backend/
│   ├── prisma/          # Prisma schema + models
│   ├── routes/          # Express route modules
│   ├── utils/           # catalog, pricing, notifications, email, auth
│   └── server.js        # API entry point
├── docs/                # architecture, API overview, environment
└── docker-compose.yml   # local Postgres + full stack
```

## Docs

[Architecture](docs/ARCHITECTURE.md) · [API overview](docs/API_OVERVIEW.md) · [Environment](docs/ENVIRONMENT.md)

## Status

Live and actively built. Bugs, ideas, and feature requests welcome — [open an issue](https://github.com/Kelpy2004/PlayWise/issues).

---

<div align="center">
<sub>Built by <a href="https://github.com/Kelpy2004">Aryan Katiyar</a> · <a href="https://playwise-production.vercel.app/">Try it live →</a></sub>
</div>
