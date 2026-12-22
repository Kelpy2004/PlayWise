// @vitest-environment jsdom
import { createRoot, type Root } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { AuthProvider } from '../context/AuthContext'
import GamePage from './GamePage'

vi.mock('../lib/telemetry', () => ({ trackEvent: vi.fn().mockResolvedValue(undefined) }))

declare const jsdom: { window: Window }

const POPUP = 'Stay updated for live events'
const LATER = new Date(Date.now() + 60 * 60 * 1000).toISOString()
const FINALS = { id: 't1', slug: 'finals', title: 'Winter Finals', gameSlug: 'valorant', status: 'UPCOMING', startsAt: LATER, endsAt: null }

let root: Root

function openGamePage(slug: string, tournaments: unknown[]) {
  const replies: Array<[string, unknown]> = [
    ['/auth/session', { user: { id: '1', username: 'player', email: 'player@example.com', role: 'user' } }],
    ['/tournaments', tournaments],
    [`/games/${slug}/`, null],
    [`/games/${slug}`, { slug, title: slug, year: 2020, genre: ['Action'], platforms: ['PC'], tags: [], description: 'A game.' }],
    ['/news', { ok: true, news: [] }]
  ]
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const reply = replies.find(([path]) => String(url).includes(path))
    return reply?.[1] === null ? Response.json({}, { status: 404 }) : Response.json(reply ? reply[1] : [])
  }))

  root.render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[`/games/${slug}`]}>
        <AuthProvider>
          <Routes>
            <Route path="/games/:slug" element={<GamePage />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </HelmetProvider>
  )
}

beforeEach(() => {
  // newer node versions define their own empty localStorage that hides the jsdom one
  vi.stubGlobal('localStorage', jsdom.window.localStorage)
  vi.stubGlobal('matchMedia', () => ({ matches: true, addListener() {}, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} })
  window.scrollTo = vi.fn()
  window.localStorage.setItem('playwise-token', 'token')
  document.body.innerHTML = '<div id="root"></div>'
  root = createRoot(document.getElementById('root')!)
})

afterEach(() => {
  root.unmount()
  window.localStorage.clear()
  vi.unstubAllGlobals()
})

test('offers tournament alerts when the game has tournaments', async () => {
  openGamePage('valorant', [FINALS])

  await vi.waitFor(() => expect(document.body.textContent).toContain(POPUP), 3000)
  // inside the page the site header would cover it
  expect(document.getElementById('root')!.textContent).not.toContain(POPUP)
})

test('does not offer tournament alerts for a game without any', async () => {
  openGamePage('hades', [])

  await vi.waitFor(() => expect(document.querySelector('h1')?.textContent).toContain('hades'), 3000)
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(document.body.textContent).not.toContain(POPUP)
})
