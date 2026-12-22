import { reportClientError } from './telemetry'

const RELOADED_AT_KEY = 'playwise-reloaded-at'
const MINUTE_MS = 60_000

export function watchForCrashes(): void {
  window.addEventListener('error', ({ error }) => {
    if (error instanceof Error) void reportClientError(error)
  })
  window.addEventListener('unhandledrejection', ({ reason }) => {
    if (reason instanceof Error) void reportClientError(reason)
  })

  // a tab left open during a deploy asks for files that are gone, and a reload gets the new ones
  window.addEventListener('vite:preloadError', () => {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT_KEY)) < MINUTE_MS) return
    sessionStorage.setItem(RELOADED_AT_KEY, String(Date.now()))
    window.location.reload()
  })
}
