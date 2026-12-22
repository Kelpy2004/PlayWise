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

function tournament(gameSlug: string, gameImage: string | null) {
  return { gameImage, id: gameSlug, slug: `${gameSlug}-cup`, title: `${gameSlug} cup`, gameSlug, status: 'LIVE_NOW', startsAt: '2026-12-01T10:00:00Z', metadata: { provider: 'startgg' } }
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

test('covers come with the tournaments, without looking up each game', async () => {
  const fetchMock = vi.fn(async (url: string) => {
    if (String(url).includes('/tournaments')) return Response.json([tournament('kog', null), tournament('dota-2', 'https://example.com/dota.jpg')])
    return Response.json({})
  })
  vi.stubGlobal('fetch', fetchMock)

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
  expect(fetchMock.mock.calls.filter(([url]) => String(url).includes('/games/'))).toEqual([])
})
