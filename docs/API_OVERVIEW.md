# API overview

The Express backend serves a REST API under `/api`. Each route module in `backend/routes` owns one area.

The public read-only calls are described in [`public/openapi.json`](../public/openapi.json). The site shows them at `/developers`, where you can try each one, and a backend test calls every endpoint in that file.

## Operational routes

| Route | Access | Purpose |
| --- | --- | --- |
| `GET /api/health` | public | Reports whether the API and database are up. |
| `GET /api/health/ready` | public | Returns 503 when the database does not answer, for monitoring. |
| `GET /api/health/integrations` | admin | Shows which integrations are configured, without secrets. |
| `GET /api/stats` | public | Site counters for the home page. |
| `GET /api/games/:slug/preview` | public | Title, description and image as plain HTML, for link previews. |
| `GET /sitemap.xml` | public | Sitemap for public pages and game pages. |
| `GET /robots.txt` | public | Crawler rules. |

## Route groups

| Prefix | Module | Responsibility |
| --- | --- | --- |
| `/api/auth` | `auth.js` | Registration, login, OAuth, password reset, session check. |
| `/api/games` | `games.js` | Catalog, search, game details, prices, reactions. |
| `/api/comments` | `comments.js` | Game comments and comment reactions. |
| `/api/users` | `users.js` | Account overview, data export and deletion, wishlist, price alerts and tournament subscriptions for the signed-in user. |
| `/api/deals` | `deals.js` | Deals, free games, deal subscriptions and price alerts. |
| `/api/news` | `news.js` | News feed, sources and news for one game. |
| `/api/tournaments` | `tournaments.js` | Tournament listings and subscriptions. |
| `/api/newsletter` | `newsletter.js` | Newsletter sign-up and unsubscribe. |
| `/api/unsubscribe` | `unsubscribe.js` | Stops deal, price or tournament alerts using the signed link from an email. |
| `/api/recommendations` | `recommendations.js` | Buy-now or wait recommendation for a game. |
| `/api/assistant` | `assistant.js` | Assistant replies. |
| `/api/contact` | `contact.js` | Contact form. |
| `/api/telemetry` | `telemetry.js` | Client events and errors. |
| `/api/analytics` | `analytics.js` | Usage analytics, admin only. |
| `/api/admin/notifications` | `adminNotifications.js` | Alerts, subscribers and delivery log, admin only. |
| `/api/admin/deals` | `adminDeals.js` | Deal management, admin only. |

## Auth

- Login and registration return a JWT. Send it as `Authorization: Bearer <token>` on protected routes.
- Tokens carry an audience, so a password reset token or OAuth state token is not accepted as a session.
- Admin routes check the role stored in the token.

## Errors and limits

- Request bodies are validated with Zod. Invalid input returns `400` with `"message": "Invalid request."` and the field errors under `details`.
- Server errors return a generic message. Details go to the logs and Sentry, never to the client.
- There is a global rate limit per IP, plus tighter limits on login, registration, password reset and the assistant. Going over returns `429`.

## Trying it locally

```bash
npm run start:backend
curl http://localhost:4000/api/health
```

With no `DATABASE_URL`, the API runs in demo mode on an in-memory store, so every route works without a database.
