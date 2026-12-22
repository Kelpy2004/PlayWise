const { skipWhileRunning } = require('../../utils/notificationScheduler')

describe('skipWhileRunning', () => {
  it('ignores a tick while the last one is still going, then runs again', async () => {
    const finish = []
    const job = vi.fn(() => new Promise((resolve) => finish.push(resolve)))
    const tick = skipWhileRunning(job)

    const first = tick()
    await tick()
    expect(job).toHaveBeenCalledTimes(1)

    finish[0]()
    await first
    void tick()
    expect(job).toHaveBeenCalledTimes(2)
  })

  it('keeps running after a failure', async () => {
    const job = vi.fn().mockRejectedValue(new Error('database down'))
    const tick = skipWhileRunning(job)

    for (let i = 0; i < 10; i++) await tick()

    expect(job).toHaveBeenCalledTimes(10)
  })
})
