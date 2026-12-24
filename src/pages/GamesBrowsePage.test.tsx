// @vitest-environment jsdom
import { createRoot, type Root } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import GamesBrowsePage from './GamesBrowsePage'

vi.mock('../context/ShellContext', () => ({ useShell: () => ({ ready: true, velFactor: 1 }) }))

const eldenRing = { slug: 'elden-ring', title: 'Elden Ring', year: 2022, genres: ['RPG'], stores: [], platforms: ['PC'], averageRating: 9.5, popularityScore: 1, image: null, banner: null, releaseTimestamp: null, publisher: null }

let root: Root
let searchAnswer: () => Response

beforeEach(() => {
  document.body.innerHTML = '<div id="root"></div>'
  root = createRoot(document.getElementById('root')!)
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (String(url).includes('/games/search?')) return searchAnswer()
    return Response.json({ games: [], pagination: { page: 1, limit: 60, total: 0, totalPages: 0 }, filters: { genres: [], stores: [] } })
  }))
})

afterEach(() => {
  root.unmount()
  vi.unstubAllGlobals()
})

function openSearch(query: string) {
  root.render(<HelmetProvider><MemoryRouter initialEntries={[`/games?q=${encodeURIComponent(query)}`]}><GamesBrowsePage /></MemoryRouter></HelmetProvider>)
}

test('a mistyped search shows the closest games and says they are not exact', async () => {
  searchAnswer = () => Response.json({ match: 'close', games: [eldenRing] })
  openSearch('elden rign')

  await vi.waitFor(() => expect(document.querySelector('a[href="/games/elden-ring"]')).toBeTruthy())
  expect(document.body.textContent).toContain('No exact match for "elden rign"')
})

test('a card shows the game name even when the cover art has it too', async () => {
  searchAnswer = () => Response.json({ match: 'found', games: [{ ...eldenRing, image: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co4jni.jpg' }] })
  openSearch('elden ring')

  await vi.waitFor(() => expect(document.querySelector('a[href="/games/elden-ring"]')).toBeTruthy())
  expect(document.querySelector('a[href="/games/elden-ring"]')!.textContent).toContain('Elden Ring')
})

test('a failed search says so instead of looking empty', async () => {
  searchAnswer = () => Response.json({ message: 'down' }, { status: 500 })
  openSearch('elden ring')

  await vi.waitFor(() => expect(document.body.textContent).toContain("Couldn't load"))
})
