// @vitest-environment jsdom
import { expect, test } from 'vitest'

import { showOriginal, sizedImage } from './sizedImage'

test('asks the Epic and Microsoft stores for a picture no wider than needed', () => {
  expect(sizedImage('https://cdn1.epicgames.com/a/cover.png', 640)).toBe('https://cdn1.epicgames.com/a/cover.png?w=640&resize=1&quality=medium')
  expect(sizedImage('https://store-images.s-microsoft.com/image/apps.1?w=2000', 640)).toBe('https://store-images.s-microsoft.com/image/apps.1?w=640&q=80')
})

test('resizes Steam event art and NVIDIA pictures on our own site', () => {
  expect(sizedImage('https://clan.akamai.steamstatic.com/images/1/a.jpg', 960)).toBe('/_vercel/image?url=https%3A%2F%2Fclan.akamai.steamstatic.com%2Fimages%2F1%2Fa.jpg&w=960&q=75')
  expect(sizedImage('https://blogs.nvidia.com/a.jpg', 960)).toBe('/_vercel/image?url=https%3A%2F%2Fblogs.nvidia.com%2Fa.jpg&w=960&q=75')
})

test('goes back to the original picture once when resizing fails', () => {
  const original = 'https://clan.akamai.steamstatic.com/images/1/a.jpg'
  const picture = document.createElement('img')
  picture.src = sizedImage(original, 960)!
  showOriginal(picture)
  expect(picture.src).toBe(original)
  showOriginal(picture)
  expect(picture.src).toBe(original)
})

test('leaves every other address alone', () => {
  const steam = 'https://shared.fastly.steamstatic.com/apps/1/header.jpg?t=17'
  expect(sizedImage(steam, 640)).toBe(steam)
  expect(sizedImage('/covers/local.webp', 640)).toBe('/covers/local.webp')
  expect(sizedImage(null, 640)).toBeNull()
})
