// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'

declare const jsdom: { window: Window }

const sendError = vi.fn(async (_report: { path: string; message: string }) => ({ ok: true }))
vi.mock('./api', () => ({ api: { reportClientError: sendError } }))

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('PROD', true)
  vi.stubGlobal('localStorage', jsdom.window.localStorage)
  sendError.mockClear()
})

const loadReporter = async () => (await import('./telemetry')).reportClientError

test('a crash is sent once, without the tokens a link can carry', async () => {
  window.history.pushState({}, '', '/reset-password?token=secret')
  const report = await loadReporter()

  await report(new Error('cover is undefined'))
  await report(new Error('cover is undefined'))

  expect(sendError).toHaveBeenCalledTimes(1)
  expect(sendError.mock.calls[0][0]).toMatchObject({ path: '/reset-password', message: 'cover is undefined' })
})

test('lost connections and browser noise are not crashes', async () => {
  const report = await loadReporter()

  await report(new TypeError('Failed to fetch'))
  await report(new Error('ResizeObserver loop limit exceeded'))

  expect(sendError).not.toHaveBeenCalled()
})

test('one broken page cannot send reports forever', async () => {
  const report = await loadReporter()

  for (let i = 0; i < 20; i++) await report(new Error(`crash ${i}`))

  expect(sendError).toHaveBeenCalledTimes(5)
})
