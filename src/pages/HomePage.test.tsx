// @vitest-environment jsdom
import { createRoot, type Root } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import HomePage from './HomePage'

vi.mock('../context/ShellContext', () => ({ useShell: () => ({ ready: true, velFactor: 1 }) }))
vi.mock('../components/home/TimeMachine', () => ({ default: () => null }))

declare const jsdom: { window: Window }

let root: Root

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

test('deals show as soon as they arrive, even while the news is still loading', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (String(url).includes('/deals')) {
      return Response.json({ deals: [{ title: 'Hades II', store: 'Steam', type: 'DISCOUNT', dealPrice: 10, originalPrice: 20, discountPct: 50, currency: 'USD' }] })
    }
    return new Promise(() => {})
  }))

  root.render(<HelmetProvider><MemoryRouter><HomePage /></MemoryRouter></HelmetProvider>)

  await vi.waitFor(() => expect(document.body.textContent).toContain('Hades II'))
})
