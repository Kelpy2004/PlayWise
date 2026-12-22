const request = require('supertest')

const prismaClient = require('../lib/prisma')

const ALERT_TABLES = ['dealSubscription', 'priceAlert', 'tournamentSubscription']
let database = null
prismaClient.isDatabaseReady = () => Boolean(database)
prismaClient.getPrisma = () => database

const { createTestApp, mountRoutes } = require('./helpers/setup')
const { env } = require('../lib/env')
const { signSessionToken } = require('../lib/tokens')
const { passwordResetEmail } = require('../utils/emailTemplates')
const { sendTournamentDigest, sendTypedNotification } = require('../utils/notificationService')

const FAN = 'fan+games@playwise.dev'
const OTHER = 'other@playwise.dev'
const originalFetch = globalThis.fetch

let app
let emails

function fakeTable() {
  const rows = [FAN, OTHER].map((email) => ({ email, isActive: true }))
  return {
    rows,
    updateMany: async ({ where, data }) => {
      const matches = rows.filter((row) => Object.entries(where).every(([field, value]) => row[field] === value))
      matches.forEach((row) => Object.assign(row, data))
      return { count: matches.length }
    }
  }
}

function getStoppedAlerts() {
  return ALERT_TABLES.flatMap((table) =>
    database[table].rows.filter((row) => !row.isActive).map((row) => `${table} ${row.email}`)
  )
}

function getUnsubscribeUrl(html) {
  const href = /href="([^"]*\/unsubscribe\?[^"]*)"/.exec(html)?.[1]
  return href && new URL(href.replace(/&amp;/g, '&'))
}

function unsubscribe(token) {
  return request(app).post('/api/unsubscribe').send({ token })
}

const sendDealAlert = () =>
  sendTypedNotification({ type: 'DEAL_ALERT', email: FAN, payload: { freeGames: [{ title: 'Hades', store: 'Steam' }], totalFree: 1 } })
const sendPriceAlert = (type) =>
  sendTypedNotification({ type, email: FAN, gameSlug: 'hades', payload: { gameTitle: 'Hades', gameSlug: 'hades', currentPrice: '$9.99' } })
const sendTournamentAlert = () =>
  sendTournamentDigest({ email: FAN, announcements: [{ type: 'TOURNAMENT_LIVE', tournament: { id: 't1', title: 'Finals' } }] })

beforeAll(() => {
  app = mountRoutes(createTestApp(), { '/api/unsubscribe': require('../routes/unsubscribe') })
})

beforeEach(() => {
  emails = []
  database = {
    ...Object.fromEntries(ALERT_TABLES.map((table) => [table, fakeTable()])),
    notificationDelivery: { create: async () => {}, createMany: async () => {} }
  }
  Object.assign(env, { EMAIL_PROVIDER: 'brevo', EMAIL_FROM: 'hello@playwise.dev', BREVO_API_KEY: 'test-key' })
  globalThis.fetch = async (_url, options) => {
    emails.push(JSON.parse(options.body))
    return Response.json({ messageId: 'm' }, { status: 201 })
  }
})

afterEach(() => {
  database = null
  globalThis.fetch = originalFetch
  Object.assign(env, { EMAIL_PROVIDER: 'smtp', EMAIL_FROM: undefined, BREVO_API_KEY: undefined })
})

describe('the unsubscribe link in alert emails', () => {
  it.each([
    ['deal alert', sendDealAlert, 'deals', 'dealSubscription'],
    ['price drop', () => sendPriceAlert('PRICE_DROP'), 'price', 'priceAlert'],
    ['target price', () => sendPriceAlert('PRICE_TARGET'), 'price', 'priceAlert'],
    ['tournament digest', sendTournamentAlert, 'tournaments', 'tournamentSubscription']
  ])('in a %s email only stops those alerts for that address', async (_name, send, alerts, table) => {
    await send()
    const url = getUnsubscribeUrl(emails[0].htmlContent)
    expect(url?.searchParams.get('alerts')).toBe(alerts)

    const res = await unsubscribe(url.searchParams.get('token'))

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ email: FAN, alerts })
    expect(getStoppedAlerts()).toEqual([`${table} ${FAN}`])
  })

  it('works a second time without an error', async () => {
    await sendDealAlert()
    const token = getUnsubscribeUrl(emails[0].htmlContent).searchParams.get('token')

    await unsubscribe(token)

    expect((await unsubscribe(token)).status).toBe(200)
  })

  it('is left out of password reset emails', () => {
    const { html } = passwordResetEmail({ username: 'fan', resetUrl: 'https://playwise.test/reset', expiresInMinutes: 60 })

    expect(getUnsubscribeUrl(html)).toBeUndefined()
  })
})

describe('POST /api/unsubscribe', () => {
  it('refuses a token changed to another address', async () => {
    await sendDealAlert()
    const [header, payload, signature] = getUnsubscribeUrl(emails[0].htmlContent).searchParams.get('token').split('.')
    const claims = JSON.parse(Buffer.from(payload, 'base64url'))
    const changed = Buffer.from(JSON.stringify({ ...claims, email: OTHER })).toString('base64url')

    const res = await unsubscribe(`${header}.${changed}.${signature}`)

    expect(res.status).toBe(400)
    expect(getStoppedAlerts()).toEqual([])
  })

  it('refuses a sign-in token', async () => {
    const res = await unsubscribe(signSessionToken({ id: '1', username: 'fan', email: FAN }))

    expect(res.status).toBe(400)
    expect(getStoppedAlerts()).toEqual([])
  })

  it('refuses a bare email address', async () => {
    const res = await request(app).post('/api/unsubscribe').send({ email: FAN })

    expect(res.status).toBe(400)
    expect(getStoppedAlerts()).toEqual([])
  })
})
