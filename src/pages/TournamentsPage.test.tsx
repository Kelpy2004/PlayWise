// @vitest-environment jsdom
import { createRoot, type Root } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { AuthProvider } from '../context/AuthContext'
import TournamentsPage from './TournamentsPage'

vi.mock('../context/ShellContext', () => ({ useShell: () => ({ toast: vi.fn() }) }))

declare const jsdom: { window: Window }

let root: Root

function tournament(gameSlug: string) {
  return { id: gameSlug, slug: `${gameSlug}-cup`, title: `${gameSlug} cup`, gameSlug, status: 'LIVE_NOW', startsAt: '2026-12-01T10:00:00Z', metadata: { provider: 'startgg' } }
}

beforeEach(() => {
  // newer node versions define their own empty localStorage that hides the jsdom one
  vi.stubGlobal('localStorage', jsdom.window.localStorage)
  document.body.innerHTML = '<div id="root"></div>'
  root = createRoot(document.getElementById('root')!)
})

afterEach(() => {
  root.unmount()
  vi.unstubAllGlobals()
})

test('a cover shows as soon as it loads, even while another game is still being looked up', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (String(url).includes('/games/slow-game')) return new Promise(() => {})
    if (String(url).includes('/games/dota-2')) return Response.json({ slug: 'dota-2', title: 'Dota 2', image: 'https://example.com/dota.jpg' })
    if (String(url).includes('/tournaments')) return Response.json([tournament('slow-game'), tournament('dota-2')])
    return Response.json({})
  }))

  root.render(
    <HelmetProvider>
      <MemoryRouter>
        <AuthProvider>
          <TournamentsPage />
        </AuthProvider>
      </MemoryRouter>
    </HelmetProvider>
  )

  await vi.waitFor(() => expect(document.querySelector('img[src="https://example.com/dota.jpg"]')).not.toBeNull())
})
