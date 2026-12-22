import type { TelemetryEventPayload } from '../types/api'
import { api } from './api'

const SESSION_KEY = 'playwise-session-id'
const MAX_REPORTS = 5
const MAX_STACK_LENGTH = 4000
// lost connections, old tabs after a deploy and browser quirks, which no fix here can change
const NOISE = /Failed to fetch|NetworkError|Load failed|dynamically imported module|Importing a module script failed|ResizeObserver loop/

const reported = new Set<string>()

function getSessionId(): string {
  const existing = window.localStorage.getItem(SESSION_KEY)
  if (existing) return existing

  const next = `pw-${crypto.randomUUID()}`
  window.localStorage.setItem(SESSION_KEY, next)
  return next
}

export async function trackEvent(payload: TelemetryEventPayload, token?: string | null): Promise<void> {
  if (typeof window === 'undefined') return

  try {
    await api.trackEvent(
      {
        ...payload,
        sessionId: getSessionId(),
        // the rest of the address can hold a password reset or unsubscribe token
        path: window.location.pathname
      },
      token
    )
  } catch {
    // Telemetry should never break the app.
  }
}

export async function reportClientError(
  error: Error,
  meta?: Record<string, unknown>
): Promise<void> {
  if (!import.meta.env.PROD || NOISE.test(error.message)) return
  if (reported.has(error.message) || reported.size >= MAX_REPORTS) return
  reported.add(error.message)

  try {
    await api.reportClientError({
      sessionId: getSessionId(),
      path: window.location.pathname,
      message: error.message,
      stack: error.stack?.slice(0, MAX_STACK_LENGTH),
      meta
    })
  } catch {
    // Monitoring should never break the app.
  }
}
