const request = require('supertest')

const prisma = require('../lib/prisma')

const originalPing = prisma.pingDatabase
let databaseUp = false
prisma.pingDatabase = async () => databaseUp

const { createApp } = require('../app')

const app = createApp()

afterAll(() => {
  prisma.pingDatabase = originalPing
})

describe('GET /api/health/ready', () => {
  it('fails when the database is down, while the plain health check stays up', async () => {
    databaseUp = false

    const ready = await request(app).get('/api/health/ready')
    const health = await request(app).get('/api/health')

    expect(ready.status).toBe(503)
    expect(ready.body).toEqual({ ok: false })
    expect(health.status).toBe(200)
  })

  it('passes when the database answers', async () => {
    databaseUp = true

    const res = await request(app).get('/api/health/ready')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true })
  })
})

describe('pingDatabase', () => {
  it('is false when the app never connected', async () => {
    expect(await originalPing()).toBe(false)
  })
})
