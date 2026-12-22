// @vitest-environment jsdom
import { createRoot, type Root } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { api } from '../lib/api'
import UnsubscribePage from './UnsubscribePage'

let root: Root

function openPage(url: string) {
  root.render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[url]}>
        <UnsubscribePage />
      </MemoryRouter>
    </HelmetProvider>
  )
}

function findButton() {
  return vi.waitFor(() => {
    const button = document.querySelector('button')
    expect(button).not.toBeNull()
    return button as HTMLButtonElement
  })
}

beforeEach(() => {
  document.body.innerHTML = '<div id="root"></div>'
  root = createRoot(document.getElementById('root')!)
})

afterEach(() => {
  root.unmount()
  vi.restoreAllMocks()
})

test('opening the link changes nothing until the button is pressed', async () => {
  const unsubscribe = vi.spyOn(api, 'unsubscribe').mockResolvedValue({ email: 'fan@playwise.dev', alerts: 'deals' })
  openPage('/unsubscribe?alerts=deals&token=abc')

  const button = await findButton()
  expect(document.body.textContent).toContain('Stop deal alerts?')
  expect(unsubscribe).not.toHaveBeenCalled()

  button.click()

  await vi.waitFor(() => expect(document.body.textContent).toContain("fan@playwise.dev won't get deal alerts any more"))
  expect(unsubscribe).toHaveBeenCalledExactlyOnceWith('abc')
  expect(document.querySelector('button')).toBeNull()
})

test('a refused link shows why and keeps the button', async () => {
  vi.spyOn(api, 'unsubscribe').mockRejectedValue(new Error('This link is broken.'))
  openPage('/unsubscribe?alerts=price&token=changed')

  const button = await findButton()
  button.click()

  await vi.waitFor(() => expect(document.body.textContent).toContain('This link is broken.'))
  expect(document.querySelector('button')?.disabled).toBe(false)
})

test('a link without its token has no button', async () => {
  openPage('/unsubscribe')

  await vi.waitFor(() => expect(document.body.textContent).toContain('This link is incomplete'))
  expect(document.querySelector('button')).toBeNull()
})
