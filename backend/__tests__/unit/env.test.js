const { parseEnv } = require('../../lib/env')

describe('parseEnv', () => {
  it('reads SMTP_SECURE=false as false', () => {
    expect(parseEnv({ SMTP_SECURE: 'false' }).SMTP_SECURE).toBe(false)
    expect(parseEnv({ SMTP_SECURE: 'true' }).SMTP_SECURE).toBe(true)
  })
})
