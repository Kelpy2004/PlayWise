// @vitest-environment jsdom
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { AuthProvider, useAuth } from '../context/AuthContext'
import { api } from '../lib/api'
import AuthPage from './AuthPage'

vi.mock('../lib/telemetry', () => ({ trackEvent: vi.fn().mockResolvedValue(undefined) }))

declare const jsdom: { window: Window }

let root: Root

function HomePage() {
  const { user } = useAuth()
  return <p>Signed in as {user?.username}</p>
}

beforeEach(() => {
  // newer node versions define their own empty localStorage that hides the jsdom one
  vi.stubGlobal('localStorage', jsdom.window.localStorage)
  vi.spyOn(api, 'fetchAuthProviders').mockResolvedValue({ providers: [] })
  document.body.innerHTML = '<div id="root"></div>'
  root = createRoot(document.getElementById('root')!)
})

afterEach(() => {
  root.unmount()
  window.localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test('a Google sign-in loads the session and leaves the login page', async () => {
  // the delay matters: replies have to overlap the way they do on a real network
  const getSession = vi.spyOn(api, 'getSession').mockImplementation(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
    return { user: { id: '1', username: 'player', email: 'player@example.com', role: 'user' } }
  })

  root.render(
    <MemoryRouter initialEntries={['/login#token=google-token&provider=google&returnTo=%2F']}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/" element={<HomePage />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  )

  await vi.waitFor(() => expect(document.body.textContent).toContain('Signed in as player'))
  // one from the login page, one from the provider picking up the new token
  expect(getSession.mock.calls.length).toBeLessThanOrEqual(2)
})
