const fs = require('fs')
const path = require('path')
const cors = require('cors')
const express = require('express')
const rateLimit = require('express-rate-limit')
const helmet = require('helmet')

const { CONTENT_SECURITY_POLICY } = require('./lib/contentSecurityPolicy')
const { env } = require('./lib/env')
const { HOUR, allowCdnCopy } = require('./lib/http')
const { httpLogger } = require('./lib/logger')
const { isDatabaseReady, pingDatabase } = require('./lib/prisma')
const { requireAdmin, requireAuth } = require('./middleware/auth')
const { errorHandler } = require('./middleware/errorHandler')
const { getIntegrationStatus } = require('./utils/integrationStatus')
const { buildRobotsTxt, buildSitemapXml } = require('./utils/seo')
const { getSiteStats } = require('./utils/siteStats')

const FRONTEND_ROOT = path.resolve(__dirname, '..', 'dist')
const DEV_ORIGINS = ['http://localhost:3456', 'http://localhost:4000']
const MINUTE_MS = 60 * 1000

const ROUTES = {
  '/api/auth': './routes/auth',
  '/api/games': './routes/games',
  '/api/comments': './routes/comments',
  '/api/contact': './routes/contact',
  '/api/telemetry': './routes/telemetry',
  '/api/users': './routes/users',
  '/api/recommendations': './routes/recommendations',
  '/api/assistant': './routes/assistant',
  '/api/tournaments': './routes/tournaments',
  '/api/newsletter': './routes/newsletter',
  '/api/unsubscribe': './routes/unsubscribe',
  '/api/admin/notifications': './routes/adminNotifications',
  '/api/deals': './routes/deals',
  '/api/admin/deals': './routes/adminDeals',
  '/api/news': './routes/news',
  '/api/analytics': './routes/analytics'
}

function getAllowedOrigins() {
  const configured = [env.APP_ORIGIN, ...String(env.CORS_ORIGINS || '').split(',')]
    .map((origin) => String(origin || '').trim())
    .filter(Boolean)

  return env.NODE_ENV === 'production' ? configured : [...configured, ...DEV_ORIGINS]
}

function createLimiter(windowMs, limit, keyGenerator) {
  return rateLimit({ windowMs, limit, keyGenerator, standardHeaders: true, legacyHeaders: false })
}

function getAttemptedAccount(req) {
  const { usernameOrEmail, email, token } = req.body || {}
  return String(usernameOrEmail || email || token || '').trim().toLowerCase()
}

// visitors behind a shared proxy IP must not lock each other out, so attempts count per account
function authAttemptKey(req) {
  return `${req.ip}:${getAttemptedAccount(req)}`
}

function createApp() {
  const app = express()

  // render's proxy sets X-Forwarded-For, without this every visitor shares its IP and one rate-limit bucket
  app.set('trust proxy', env.TRUST_PROXY)

  app.use(helmet({ contentSecurityPolicy: { useDefaults: false, directives: CONTENT_SECURITY_POLICY } }))
  app.use(cors({ origin: getAllowedOrigins(), credentials: true }))
  app.use(createLimiter(MINUTE_MS, env.API_RATE_LIMIT_MAX))
  app.use(express.json({ limit: '1mb' }))
  app.use(express.urlencoded({ extended: true }))
  app.use(httpLogger)

  // login and password endpoints are what attackers brute force, the assistant spends paid API quota
  const authLimiter = createLimiter(15 * MINUTE_MS, env.AUTH_RATE_LIMIT_MAX, authAttemptKey)
  // calls straight to the render url can fake their IP, so each account also has a limit across all addresses
  const accountLimiter = createLimiter(15 * MINUTE_MS, env.AUTH_RATE_LIMIT_MAX * 5, getAttemptedAccount)
  app.use(
    ['/api/auth/login', '/api/auth/register', '/api/auth/forgot-password', '/api/auth/reset-password'],
    authLimiter,
    accountLimiter
  )
  app.use('/api/assistant', createLimiter(10 * MINUTE_MS, env.ASSISTANT_RATE_LIMIT_MAX))
  // each report counts against the sentry quota
  app.use('/api/telemetry/errors', createLimiter(10 * MINUTE_MS, 20))

  // most answers depend on who is asking, the public ones opt in with allowCdnCopy
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, databaseReady: isDatabaseReady(), uptimeMinutes: Math.floor(process.uptime() / 60) })
  })

  // separate from /api/health because a host may restart the app when that one fails, and a restart won't fix the database
  app.get('/api/health/ready', async (_req, res) => {
    const ok = await pingDatabase()
    res.status(ok ? 200 : 503).json({ ok })
  })

  app.get('/api/health/integrations', requireAuth, requireAdmin, (_req, res) => {
    res.json({ ok: true, integrations: getIntegrationStatus() })
  })

  app.get('/api/stats', (_req, res) => {
    const stats = getSiteStats()
    if (stats.gameCount) allowCdnCopy(res, { fresh: 300, stale: 24 * HOUR })
    res.json(stats)
  })

  app.get('/sitemap.xml', async (req, res) => {
    res.type('application/xml').send(await buildSitemapXml(req))
  })

  app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send(buildRobotsTxt(req))
  })

  for (const [prefix, modulePath] of Object.entries(ROUTES)) {
    app.use(prefix, require(modulePath))
  }

  if (fs.existsSync(path.join(FRONTEND_ROOT, 'index.html'))) {
    app.use(express.static(FRONTEND_ROOT, { redirect: false }))
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(FRONTEND_ROOT, 'index.html'))
    })
  } else {
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.status(503).send('Frontend build not found. Run npm run build before starting the server.')
    })
  }

  app.use(errorHandler)

  return app
}

module.exports = { createApp }
