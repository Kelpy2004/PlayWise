import { expect, test } from 'vitest'

import { sizedImage } from './sizedImage'

test('asks the Epic and Microsoft stores for a picture no wider than needed', () => {
  expect(sizedImage('https://cdn1.epicgames.com/a/cover.png', 640)).toBe('https://cdn1.epicgames.com/a/cover.png?w=640&resize=1&quality=medium')
  expect(sizedImage('https://store-images.s-microsoft.com/image/apps.1?w=2000', 640)).toBe('https://store-images.s-microsoft.com/image/apps.1?w=640&q=80')
})

test('leaves every other address alone', () => {
  const steam = 'https://shared.fastly.steamstatic.com/apps/1/header.jpg?t=17'
  expect(sizedImage(steam, 640)).toBe(steam)
  expect(sizedImage('/covers/local.webp', 640)).toBe('/covers/local.webp')
  expect(sizedImage(null, 640)).toBeNull()
})
