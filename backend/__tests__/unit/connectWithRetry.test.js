const { connectWithRetry } = require('../../lib/connectWithRetry')

describe('connectWithRetry', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('keeps trying until the database accepts the connection', async () => {
    const connect = vi
      .fn()
      .mockRejectedValueOnce(new Error('unreachable'))
      .mockRejectedValueOnce(new Error('unreachable'))
      .mockResolvedValue(true)

    const connected = connectWithRetry(connect)
    await vi.runAllTimersAsync()
    await connected

    expect(connect).toHaveBeenCalledTimes(3)
  })

  it('waits longer after each failure, up to one minute', async () => {
    const attemptTimes = []
    const connect = vi.fn(async () => {
      attemptTimes.push(Date.now())
      if (attemptTimes.length < 8) throw new Error('unreachable')
    })

    const connected = connectWithRetry(connect)
    await vi.runAllTimersAsync()
    await connected

    const waits = attemptTimes.slice(1).map((time, index) => time - attemptTimes[index])
    expect(waits).toEqual([2_000, 4_000, 8_000, 16_000, 32_000, 60_000, 60_000])
  })
})
