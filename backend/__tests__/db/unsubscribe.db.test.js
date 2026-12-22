const request = require('supertest')

const { connectPrisma, disconnectPrisma, getPrisma } = require('../../lib/prisma')
const { signUnsubscribeToken } = require('../../lib/tokens')
const { createTestApp, mountRoutes } = require('../helpers/setup')
const { resetDatabase } = require('./helpers')

const FAN = 'fan@playwise.dev'
const OTHER = 'other@playwise.dev'

let app

async function getActiveAlerts() {
  const query = { where: { isActive: true }, select: { email: true }, orderBy: { email: 'asc' } }
  const [deals, price, tournaments] = await Promise.all([
    getPrisma().dealSubscription.findMany(query),
    getPrisma().priceAlert.findMany(query),
    getPrisma().tournamentSubscription.findMany(query)
  ])
  const getEmails = (rows) => rows.map((row) => row.email)
  return { deals: getEmails(deals), price: getEmails(price), tournaments: getEmails(tournaments) }
}

beforeAll(async () => {
  await connectPrisma()
  app = mountRoutes(createTestApp(), { '/api/unsubscribe': require('../../routes/unsubscribe') })
})
afterAll(disconnectPrisma)

beforeEach(async () => {
  await resetDatabase()
  await getPrisma().dealSubscription.createMany({ data: [{ email: FAN }, { email: OTHER }] })
  await getPrisma().priceAlert.createMany({
    data: [{ email: FAN, gameSlug: 'hades' }, { email: FAN, gameSlug: 'celeste' }, { email: OTHER, gameSlug: 'hades' }]
  })
  await getPrisma().tournamentSubscription.createMany({
    data: [{ email: FAN }, { email: FAN, scope: 'GAME', gameSlug: 'valorant' }, { email: OTHER }]
  })
})

it.each(['deals', 'price', 'tournaments'])('the %s link stops every one of those alerts for its address', async (alerts) => {
  const before = await getActiveAlerts()

  const res = await request(app).post('/api/unsubscribe').send({ token: signUnsubscribeToken(FAN, alerts) })

  expect(res.status).toBe(200)
  expect(await getActiveAlerts()).toEqual({ ...before, [alerts]: [OTHER] })
})
