// @vitest-environment jsdom
import { createRoot, type Root } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { AuthProvider, useAuth } from '../context/AuthContext'
import { api } from '../lib/api'
import AuthPage from './AuthPage'
import NotFoundPage from './NotFoundPage'

vi.mock('../lib/telemetry', () => ({ trackEvent: vi.fn().mockResolvedValue(undefined) }))

declare const jsdom: { window: Window }

let root: Root

function HomePage() {
  const { user } = useAuth()
  return <p>Signed in as {user?.username}</p>
}

function openPage(path: string) {
  root.render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/register" element={<AuthPage mode="register" />} />
            <Route path="/" element={<HomePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </HelmetProvider>
  )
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

  openPage('/login#token=google-token&provider=google&returnTo=%2F')

  await vi.waitFor(() => expect(document.body.textContent).toContain('Signed in as player'))
  // one from the login page, one from the provider picking up the new token
  expect(getSession.mock.calls.length).toBeLessThanOrEqual(2)
})

test.each([
  ['/login', 'Log in | PlayWise'],
  ['/register', 'Sign up | PlayWise'],
  ['/no-such-page', 'Page not found | PlayWise']
])('%s has its own browser tab title', async (path, title) => {
  openPage(path)

  await vi.waitFor(() => expect(document.title).toBe(title))
})
