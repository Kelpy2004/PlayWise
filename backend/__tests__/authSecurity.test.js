const jwt = require('jsonwebtoken')
const request = require('supertest')

const { createTestApp, mountRoutes } = require('./helpers/setup')
const { getDemoUsers, resetRuntimeStoreForTests } = require('../utils/runtimeStore')

const SECRET = process.env.JWT_SECRET
const PASSWORD = 'Str0ng!Pass'

let app

function register(username, extra = {}) {
  return request(app)
    .post('/api/auth/register')
    .send({ username, email: `${username}@playwise.dev`, password: PASSWORD, ...extra })
}

function getSession(token) {
  return request(app).get('/api/auth/session').set('Authorization', `Bearer ${token}`)
}

beforeAll(() => {
  app = mountRoutes(createTestApp(), { '/api/auth': require('../routes/auth') })
})

beforeEach(() => {
  resetRuntimeStoreForTests()
})

describe('admin role assignment', () => {
  it('does not make the first registered user an admin', async () => {
    const res = await register('firstplayer')

    expect(res.status).toBe(201)
    expect(res.body.user.role).toBe('user')
  })
})

describe('session tokens', () => {
  it('rejects a password-reset token used as a session', async () => {
    const { body } = await register('resetabuser')
    const resetToken = jwt.sign({ sub: body.user.id, purpose: 'password-reset' }, SECRET)

    const res = await getSession(resetToken)

    expect(res.status).toBe(401)
  })

  it('rejects an OAuth state token used as a session', async () => {
    const stateToken = jwt.sign({ provider: 'google', returnTo: '/' }, SECRET)

    const res = await getSession(stateToken)

    expect(res.status).toBe(401)
  })
})

describe('password reset', () => {
  it('accepts a reset token once and rejects it after the password changes', async () => {
    const { body } = await register('resetonce')
    const { signPasswordResetToken } = require('../lib/tokens')
    const user = getDemoUsers().find((entry) => entry.id === body.user.id)
    const token = signPasswordResetToken(user)

    const first = await request(app).post('/api/auth/reset-password').send({ token, password: 'N3w!Passw0rd' })
    const second = await request(app).post('/api/auth/reset-password').send({ token, password: 'An0ther!Pass' })

    expect(first.status).toBe(200)
    expect(second.status).toBe(400)
  })
})
