const request = require('supertest')

const sentry = require('../lib/sentry')
const originalCapture = sentry.captureException
const captured = []
sentry.captureException = (error, context) => captured.push({ error, context })

const { createApp } = require('../app')

afterAll(() => {
  sentry.captureException = originalCapture
})

describe('POST /api/telemetry/errors', () => {
  it('passes a browser crash on to error monitoring', async () => {
    const res = await request(createApp())
      .post('/api/telemetry/errors')
      .send({ message: 'cover is undefined', stack: 'Error: cover is undefined\n    at GamePage', path: '/games/hades' })

    expect(res.status).toBe(201)
    expect(captured).toHaveLength(1)
    expect(captured[0].error).toMatchObject({ name: 'BrowserError', message: 'cover is undefined' })
    expect(captured[0].error.stack).toContain('at GamePage')
    expect(captured[0].context.path).toBe('/games/hades')
  })
})
