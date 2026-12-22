// @vitest-environment jsdom
import { createRoot, type Root } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { AuthProvider } from '../context/AuthContext'
import { api } from '../lib/api'
import AccountPage from './AccountPage'

declare const jsdom: { window: Window }

vi.mock('../context/ShellContext', () => ({ useShell: () => ({ toast: () => {} }) }))

let root: Root

function openPage() {
  root.render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/account']}>
        <AuthProvider>
          <Routes>
            <Route path="/account" element={<AccountPage />} />
            <Route path="/login" element={<p>Login page</p>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </HelmetProvider>
  )
}

function findButton(name: string) {
  return vi.waitFor(() => {
    const button = [...document.querySelectorAll('button')].find((item) => (item.getAttribute('aria-label') || item.textContent) === name)
    expect(button, name).toBeDefined()
    return button as HTMLButtonElement
  })
}

beforeEach(() => {
  // newer node versions define their own empty localStorage that hides the jsdom one
  vi.stubGlobal('localStorage', jsdom.window.localStorage)
  document.body.innerHTML = '<div id="root"></div>'
  root = createRoot(document.getElementById('root')!)
  window.localStorage.setItem('playwise-token', 'session')
  vi.spyOn(api, 'getSession').mockResolvedValue({ user: { id: '1', username: 'fan', email: 'fan@playwise.dev', role: 'user' } })
  vi.spyOn(api, 'fetchAccountOverview').mockResolvedValue({
    wishlist: [{ slug: 'hades', title: 'Hades', year: 2020, image: null }],
    priceAlerts: [{ id: 'a1', gameSlug: 'hades', title: 'Hades' }],
    tournamentAlerts: [{ id: 't1', gameSlug: null, title: null }],
    dealAlerts: true
  })
})

afterEach(() => {
  root.unmount()
  window.localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test('removing a game and turning off an alert updates the page', async () => {
  const removeFavorite = vi.spyOn(api, 'removeFavorite').mockResolvedValue({ ok: true })
  const deletePriceAlert = vi.spyOn(api, 'deletePriceAlert').mockResolvedValue({ ok: true })
  openPage()

  ;(await findButton('Remove Hades from your wishlist')).click()
  await vi.waitFor(() => expect(document.body.textContent).toContain('Nothing saved yet'))
  expect(removeFavorite).toHaveBeenCalledWith('hades', 'session')

  ;(await findButton('Turn off: Price drops on Hades')).click()
  await vi.waitFor(() => expect(document.body.textContent).not.toContain('Price drops on Hades'))
  expect(deletePriceAlert).toHaveBeenCalledWith('a1', 'session')
  expect(document.body.textContent).toContain('All tournaments')
})

test('the account is only deleted after typing the username', async () => {
  const deleteAccount = vi.spyOn(api, 'deleteAccount').mockResolvedValue({ ok: true })
  openPage()

  const button = await findButton('Delete my account')
  expect(button.disabled).toBe(true)

  const input = document.querySelector('input')!
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'fan')
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await vi.waitFor(() => expect(button.disabled).toBe(false))
  button.click()

  await vi.waitFor(() => expect(document.body.textContent).toContain('Your account is deleted'))
  expect(deleteAccount).toHaveBeenCalledExactlyOnceWith({ username: 'fan' }, 'session')
  expect(window.localStorage.getItem('playwise-token')).toBeNull()
})

test('someone signed out is sent to the login page', async () => {
  window.localStorage.clear()
  openPage()

  await vi.waitFor(() => expect(document.body.textContent).toContain('Login page'))
})
