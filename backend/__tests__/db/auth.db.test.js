const request = require('supertest')

const { createApp } = require('../../app')
const { query } = require('../../lib/postgres')
const { signPasswordResetToken } = require('../../lib/tokens')
const { resolveOAuthUser } = require('../../services/oauth')
const { findUserByEmail } = require('../../services/userAccounts')
const { resetDatabase } = require('./helpers')

const PASSWORD = 'Str0ng!Pass'

let app

function register(username, email = `${username}@playwise.dev`) {
  return request(app).post('/api/auth/register').send({ username, email, password: PASSWORD })
}

function login(usernameOrEmail, password = PASSWORD) {
  return request(app).post('/api/auth/login').send({ usernameOrEmail, password })
}

// a fresh app per test also resets the auth rate limiter, which these tests would otherwise trip
beforeEach(async () => {
  await resetDatabase()
  app = createApp()
})

describe('register and login', () => {
  it('stores the user and signs them in by username or email', async () => {
    const registered = await register('dbplayer')
    const byUsername = await login('DBPlayer')
    const byEmail = await login('DBPLAYER@playwise.dev')

    expect(registered.status).toBe(201)
    expect(registered.body.user.role).toBe('user')
    expect(byUsername.status).toBe(200)
    expect(byEmail.status).toBe(200)
  })

  it('rejects a second account with the same email', async () => {
    await register('first', 'shared@playwise.dev')

    const res = await register('second', 'shared@playwise.dev')

    expect(res.status).toBe(409)
  })

  it('promotes an ADMIN_EMAILS address to admin when it logs in', async () => {
    await register('boss')
    await query(`update "User" set role = 'USER' where email = 'boss@playwise.dev'`)

    const res = await login('boss')
    const stored = await findUserByEmail('boss@playwise.dev')

    expect(res.body.user.role).toBe('admin')
    expect(stored.role).toBe('ADMIN')
  })
})

describe('password reset', () => {
  it('works once per link', async () => {
    await register('forgetful')
    const token = signPasswordResetToken(await findUserByEmail('forgetful@playwise.dev'))

    const first = await request(app).post('/api/auth/reset-password').send({ token, password: 'N3w!Passw0rd' })
    const replay = await request(app).post('/api/auth/reset-password').send({ token, password: 'An0ther!Pass' })

    expect(first.status).toBe(200)
    expect(replay.status).toBe(400)
    expect((await login('forgetful', 'N3w!Passw0rd')).status).toBe(200)
  })
})

describe('OAuth account linking', () => {
  const profile = {
    provider: 'google',
    providerAccountId: 'google-123',
    email: 'linked@playwise.dev',
    name: 'Linked',
    avatarUrl: 'https://example.com/a.png',
    usernameHint: 'linked'
  }

  it('links a verified email and finds the account again by provider id', async () => {
    await register('linked')

    const first = await resolveOAuthUser({ ...profile, emailVerified: true })
    const again = await resolveOAuthUser({ ...profile, email: '', emailVerified: false })
    const accounts = await query(`select provider from "ProviderAccount" where "userId" = $1`, [first.id])

    expect(again.id).toBe(first.id)
    expect(first.avatarUrl).toBe(profile.avatarUrl)
    expect(accounts.rows).toEqual([{ provider: 'GOOGLE' }])
  })

  it('creates a separate account when the provider email is unverified', async () => {
    const owner = (await register('linked')).body.user

    const user = await resolveOAuthUser({ ...profile, provider: 'microsoft', emailVerified: false })

    expect(user.id).not.toBe(owner.id)
    expect(user.email).toMatch(/@oauth\.playwise\.local$/)
  })
})
