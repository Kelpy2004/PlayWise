// @vitest-environment jsdom
import { createRoot, type Root } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import App from './App'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'

vi.mock('./lib/telemetry', () => ({ trackEvent: vi.fn().mockResolvedValue(undefined) }))

declare const jsdom: { window: Window }

let root: Root

beforeEach(() => {
  // newer node versions define their own empty localStorage that hides the jsdom one
  vi.stubGlobal('localStorage', jsdom.window.localStorage)
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  window.scrollTo = vi.fn()
  window.sessionStorage.setItem('pw.intro.played', '1')
  document.body.innerHTML = '<div id="root"></div>'
  root = createRoot(document.getElementById('root')!)
})

afterEach(() => {
  root.unmount()
  window.sessionStorage.clear()
  vi.unstubAllGlobals()
})

test.each([
  ['Privacy', 'What PlayWise stores'],
  ['Terms', 'Prices and dates'],
  ['Cookie Policy', 'What your browser saves']
])('the %s link in the footer opens its page', async (label, heading) => {
  root.render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/no-such-page']}>
        <AuthProvider>
          <ThemeProvider>
            <App />
          </ThemeProvider>
        </AuthProvider>
      </MemoryRouter>
    </HelmetProvider>
  )

  const link = await vi.waitFor(() => {
    const match = [...document.querySelectorAll('footer a')].find((a) => a.textContent === label)
    expect(match).toBeDefined()
    return match as HTMLAnchorElement
  })
  link.click()

  await vi.waitFor(() => {
    const headings = [...document.querySelectorAll('h2')].map((h) => h.textContent)
    expect(headings).toContain(heading)
  })
})
