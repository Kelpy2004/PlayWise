// @vitest-environment jsdom
import { createRoot, type Root } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { AuthProvider } from '../context/AuthContext'
import DealsPage from './DealsPage'

vi.mock('../lib/telemetry', () => ({ trackEvent: vi.fn().mockResolvedValue(undefined) }))
vi.mock('../context/ShellContext', () => ({ useShell: () => ({ toast: vi.fn() }) }))

declare const jsdom: { window: Window }

const EMAIL = 'player@example.com'

let root: Root
let changes: string[]

function openDealsPage({ dealEmailsOn = false, priceAlerts = [] as string[] } = {}) {
  const replies: Array<[string, unknown]> = [
    ['/auth/session', { user: { id: '1', username: 'player', email: EMAIL, role: 'user' } }],
    ['/users/me/price-alerts', priceAlerts.map((gameSlug) => ({ id: gameSlug, gameSlug, isActive: true }))],
    ['/deals/subscribe', { ok: true, subscriptions: dealEmailsOn ? [{ id: 's1', email: EMAIL, isActive: true }] : [] }],
    ['/deals', { ok: true, count: 0, deals: [] }],
    ['/games', [{ slug: 'hades', title: 'Hades' }]]
  ]
  vi.stubGlobal('fetch', vi.fn(async (url: string, options?: RequestInit) => {
    const method = options?.method || 'GET'
    if (method !== 'GET') changes.push(`${method} ${String(url).replace(/^.*\/api/, '')}`)
    return Response.json(replies.find(([path]) => String(url).includes(path))?.[1] ?? [])
  }))

  root.render(
    <HelmetProvider>
      <MemoryRouter>
        <AuthProvider>
          <DealsPage />
        </AuthProvider>
      </MemoryRouter>
    </HelmetProvider>
  )
}

function findButton(text: string) {
  return vi.waitFor(() => {
    const button = [...document.querySelectorAll('button')].find((entry) => entry.textContent?.includes(text))
    expect(button).toBeDefined()
    return button!
  })
}

async function openAlerts() {
  ;(await findButton('Set alert for deals')).click()
  await findButton('Save alerts')
  document.querySelector<HTMLInputElement>('input[type="email"]')!.value = EMAIL
}

function getDealEmailsBox() {
  return document.querySelector<HTMLInputElement>('input[type="checkbox"]')!
}

async function saveAlerts() {
  ;(await findButton('Save alerts')).click()
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
}

beforeEach(() => {
  changes = []
  // newer node versions define their own empty localStorage that hides the jsdom one
  vi.stubGlobal('localStorage', jsdom.window.localStorage)
  window.localStorage.setItem('playwise-alerts', JSON.stringify({ list: ['Hades'], email: EMAIL }))
  document.body.innerHTML = '<div id="root"></div>'
  root = createRoot(document.getElementById('root')!)
})

afterEach(() => {
  root.unmount()
  window.localStorage.clear()
  vi.unstubAllGlobals()
})

test('saving a price alert does not turn on deal emails', async () => {
  openDealsPage()
  await openAlerts()

  await saveAlerts()

  expect(changes).toEqual(['POST /deals/price-alerts'])
})

test('ticking the box turns on deal emails', async () => {
  openDealsPage()
  await openAlerts()

  getDealEmailsBox().click()
  await saveAlerts()

  expect(changes).toEqual(['POST /deals/price-alerts', 'POST /deals/subscribe'])
})

test('deal emails can be turned on without picking a game', async () => {
  window.localStorage.removeItem('playwise-alerts')
  openDealsPage()
  await openAlerts()

  getDealEmailsBox().click()
  await saveAlerts()

  expect(changes).toEqual(['POST /deals/subscribe'])
})

test('a signed-in player with deal emails on can turn them off', async () => {
  window.localStorage.setItem('playwise-token', 'token')
  openDealsPage({ dealEmailsOn: true })
  await openAlerts()
  await vi.waitFor(() => expect(getDealEmailsBox().checked).toBe(true))

  getDealEmailsBox().click()
  await saveAlerts()

  expect(changes).toEqual(['POST /deals/price-alerts', 'DELETE /deals/subscribe'])
})

test('removing the last game turns its price alert off', async () => {
  window.localStorage.removeItem('playwise-alerts')
  window.localStorage.setItem('playwise-token', 'token')
  openDealsPage({ priceAlerts: ['hades'] })
  await openAlerts()

  ;(await findButton('Added')).click()
  await saveAlerts()

  expect(changes).toEqual(['DELETE /deals/price-alerts'])
})

test('saving keeps price alerts for games the page does not list', async () => {
  window.localStorage.removeItem('playwise-alerts')
  window.localStorage.setItem('playwise-token', 'token')
  openDealsPage({ priceAlerts: ['hades', 'not-in-catalog'] })
  await openAlerts()
  await findButton('Added')

  await saveAlerts()

  expect(changes).toEqual(['POST /deals/price-alerts'])
})

test('the alert window opens outside the page, where the site header cannot cover it', async () => {
  openDealsPage()

  await openAlerts()

  expect(document.querySelector('#root [role="dialog"]')).toBeNull()
})
