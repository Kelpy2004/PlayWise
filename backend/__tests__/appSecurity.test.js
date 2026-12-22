const request = require('supertest')

const APP_ORIGIN = 'https://playwise.test'
// env is parsed once on first require, so this has to be set before the app is loaded
process.env.APP_ORIGIN = APP_ORIGIN

const { createApp } = require('../app')

let app

beforeAll(() => {
  app = createApp()
})

describe('CORS', () => {
  it('allows the configured app origin', async () => {
    const res = await request(app).get('/api/health').set('Origin', APP_ORIGIN)

    expect(res.headers['access-control-allow-origin']).toBe(APP_ORIGIN)
  })

  it('does not allow an unknown origin', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example')

    expect(res.headers['access-control-allow-origin']).toBeUndefined()
  })
})

describe('content security policy', () => {
  it('only allows scripts from the site itself', async () => {
    const res = await request(app).get('/api/health')
    const policy = res.headers['content-security-policy']

    expect(policy).toContain("script-src 'self'")
    expect(policy).not.toMatch(/script-src[^;]*unsafe/)
    expect(policy).toContain("frame-ancestors 'none'")
  })
})

describe('auth rate limit', () => {
  it('blocks repeated login attempts from one client', async () => {
    const attempt = () =>
      request(app).post('/api/auth/login').send({ usernameOrEmail: 'nobody', password: 'Wrong!Pass1' })

    const statuses = []
    for (let i = 0; i < 12; i += 1) {
      statuses.push((await attempt()).status)
    }

    expect(statuses.slice(0, 10).every((status) => status === 401)).toBe(true)
    expect(statuses.at(-1)).toBe(429)
  })

  it('does not lock out other accounts that share the same IP', async () => {
    const res = await request(app).post('/api/auth/login').send({ usernameOrEmail: 'someone-else', password: 'Wrong!Pass1' })

    expect(res.status).toBe(401)
  })

  it('blocks attempts on one account that each come from a different address', async () => {
    // same limiter as login, without hashing a password 50 times
    const attemptFrom = (address) =>
      request(app)
        .post('/api/auth/forgot-password')
        .set('X-Forwarded-For', address)
        .send({ email: 'targeted@example.com' })

    const allowed = await Promise.all(Array.from({ length: 50 }, (_, i) => attemptFrom(`203.0.113.${i}`)))
    expect(allowed.every((res) => res.status === 200)).toBe(true)

    expect((await attemptFrom('203.0.113.200')).status).toBe(429)
  })
})

describe('caching', () => {
  it('is off for every API answer that does not ask for it', async () => {
    const res = await request(app).get('/api/auth/providers')
    expect(res.headers['cache-control']).toBe('no-store')
  })
})

describe('health endpoint', () => {
  it('does not expose server internals', async () => {
    const res = await request(app).get('/api/health')

    expect(res.status).toBe(200)
    expect(res.body).not.toHaveProperty('frontendRoot')
    expect(res.body).not.toHaveProperty('integrations')
  })
})

describe('analytics', () => {
  it('requires an admin session', async () => {
    const res = await request(app).get('/api/analytics/activity')

    expect(res.status).toBe(401)
  })
})
