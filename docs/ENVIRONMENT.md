# Environment and deployment

All credentials and settings come from environment variables. Locally they live in `backend/.env`, which `backend/.env.example` documents in full. In production they are set in the hosting dashboard. Never commit a real `.env` file.

## Minimum to run

Nothing is required for a local run. With an empty `DATABASE_URL` the API starts in demo mode on an in-memory store, and a development-only JWT secret is used.

Production needs at least:

```text
NODE_ENV=production
DATABASE_URL=postgresql://USER:PASSWORD@HOST:PORT/DATABASE
APP_ORIGIN=https://your-site.example
JWT_SECRET=at-least-32-random-characters
```

The API refuses to start in production if `JWT_SECRET` is missing or shorter than 32 characters. One way to make one:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Changing `JWT_SECRET` signs everyone out.

## Database

```text
DB_CONNECTION_LIMIT=5
PG_POOL_MAX=3
PG_IDLE_TIMEOUT_MS=10000
PG_CONNECTION_TIMEOUT_MS=30000
```

Keep these low on free Postgres plans. Supabase pooler URLs on port 5432 are moved to the transaction pooler on 6543 automatically.

## Network and security

```text
CORS_ORIGINS=
TRUST_PROXY=1
API_RATE_LIMIT_MAX=180
AUTH_RATE_LIMIT_MAX=10
ASSISTANT_RATE_LIMIT_MAX=15
```

- `CORS_ORIGINS` is a comma-separated list of extra origins allowed to call the API. `APP_ORIGIN` is always allowed.
- `TRUST_PROXY` is the number of proxies in front of the API. It must be right for rate limits to see the real client IP. The live site needs `4`, because requests pass through Vercel, Cloudflare and Render's own proxies. Each request log line has a `clientIp` field. If it shows the same few addresses for every visitor, the value is too low.
- `API_RATE_LIMIT_MAX` is per minute. `AUTH_RATE_LIMIT_MAX` covers login, registration and password reset per 15 minutes, for one address and account. One account also can't get more than five times that from all addresses together. `ASSISTANT_RATE_LIMIT_MAX` is per 10 minutes.

## Admin access

```text
ADMIN_EMAILS=you@example.com
ADMIN_SETUP_CODE=
```

Accounts with an email in `ADMIN_EMAILS` become admins when they sign in. `ADMIN_SETUP_CODE` lets someone register as an admin by entering the code at sign-up. Leave it empty unless you need it.

## Sign-in providers

```text
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
MICROSOFT_CLIENT_ID=
MICROSOFT_CLIENT_SECRET=
MICROSOFT_TENANT_ID=common
APPLE_CLIENT_ID=
APPLE_TEAM_ID=
APPLE_KEY_ID=
APPLE_PRIVATE_KEY=
```

Each provider shows up on the sign-in page once its keys are set. The callback URL is `APP_ORIGIN/api/auth/oauth/<provider>/callback`.

## Data sources

```text
IGDB_CLIENT_ID=
IGDB_CLIENT_SECRET=
ITAD_API_KEY=
ITAD_COUNTRY=IN
STARTGG_API_TOKEN=
FACEIT_API_KEY=
PANDASCORE_API_TOKEN=
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
```

All are optional. Without a key, that feature falls back to seed data or built-in replies instead of failing.

## Email

```text
EMAIL_PROVIDER=brevo
EMAIL_FROM=
EMAIL_REPLY_TO=
BREVO_API_KEY=
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
```

`EMAIL_PROVIDER` is `brevo` or `smtp`.

- `brevo` sends over HTTPS and only needs `BREVO_API_KEY` and an `EMAIL_FROM` address verified in Brevo. Use this on Render's free plan, which blocks outgoing SMTP on ports 25, 465 and 587.
- `smtp` uses the `SMTP_*` values. For Gmail, use an app password.

Free providers cap daily sends, so keep `NOTIFICATION_BATCH_LIMIT` low.

## Jobs

```text
PRICE_ALERT_JOB_INTERVAL_MS=300000
TOURNAMENT_JOB_INTERVAL_MS=60000
TOURNAMENT_SOON_WINDOW_MINUTES=30
NOTIFICATION_BATCH_LIMIT=200
DEALS_JOB_INTERVAL_MS=300000
DEV_LIGHT_START=false
```

Jobs run inside the API process, which assumes a single instance. `DEV_LIGHT_START=true` skips the jobs and the catalog sync for faster local restarts. On Render, the process also calls its own public address every ten minutes so the free plan does not put it to sleep. Render sets `RENDER_EXTERNAL_URL` for that by itself.

## Monitoring

```text
SENTRY_DSN=
SENTRY_ENVIRONMENT=production
SENTRY_TRACES_SAMPLE_RATE=0.15
LOG_LEVEL=info
```

Browser crashes are sent to `/api/telemetry/errors`. The API logs them and passes them to Sentry, so the frontend needs no Sentry setting of its own.

## Database migrations

The schema is versioned in `backend/prisma/migrations`. Deploy changes with:

```bash
npm --prefix backend run db:migrate
```

On Render, run this as part of the build or pre-deploy command so the schema is in place before the new code starts.

The production database was created with `prisma db push` before migrations existed. Before the first `db:migrate` there, do this once from `backend/` with `DATABASE_URL` pointing at production. First check that the live schema matches `schema.prisma`, which should print an empty migration:

```bash
npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --script
```

Then mark the first migration as already applied:

```bash
npx prisma migrate resolve --applied 0_init
```

To change the schema later, edit `schema.prisma` and run `npm --prefix backend run db:migrate:new` against a local database. That creates a new migration to commit.

## Deployment checklist

- Set `NODE_ENV`, `DATABASE_URL`, `APP_ORIGIN` and a strong `JWT_SECRET` on the API host.
- Set `TRUST_PROXY` to match the number of proxies in front of the API.
- Add each OAuth callback URL in the provider's console.
- Run migrations before starting the new version.
- Check `/api/health/ready`, `/sitemap.xml` and `/robots.txt` after deploying. The Production check workflow does this every 6 hours, and GitHub emails me when it fails.
