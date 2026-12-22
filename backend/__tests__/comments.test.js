const request = require('supertest')

const { createTestApp, mountRoutes } = require('./helpers/setup')
const { createUser } = require('../services/userAccounts')
const { resetRuntimeStoreForTests } = require('../utils/runtimeStore')

let app

beforeAll(() => {
  app = mountRoutes(createTestApp(), { '/api/comments': require('../routes/comments') })
})

beforeEach(async () => {
  resetRuntimeStoreForTests()
  await createUser({ username: 'realplayer', email: 'real@playwise.dev', passwordHash: 'hash', role: 'USER', verified: true })
})

describe('POST /api/comments/:slug as a guest', () => {
  it('rejects a guest name that belongs to a registered user', async () => {
    const res = await request(app)
      .post('/api/comments/assassins-creed')
      .send({ username: 'RealPlayer', message: 'pretending to be someone else' })

    expect(res.status).toBe(409)
  })

  it('accepts a guest name nobody has registered', async () => {
    const res = await request(app)
      .post('/api/comments/assassins-creed')
      .send({ username: 'just_visiting', message: 'nice game' })

    expect(res.status).toBe(201)
    expect(res.body.userId).toBeNull()
  })
})
