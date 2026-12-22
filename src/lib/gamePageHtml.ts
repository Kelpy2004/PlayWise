import type { GameRecord } from '../types/catalog'
import { escapeHtml, withHead } from './pageHead.js'

export function buildGameSeo(game: GameRecord, origin: string) {
  const description = game.description || game.heroTag || `Prices, reviews and system requirements for ${game.title}.`
  const image = game.image || game.banner || `${origin}/og-image.png`
  return {
    title: `${game.title} | PlayWise`,
    description,
    image,
    url: `${origin}/games/${game.slug}`,
    type: 'article',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'VideoGame',
      name: game.title,
      description,
      image,
      genre: (game.genre || game.genres || []).filter(Boolean),
      operatingSystem: (game.supportedPlatforms || game.platform || []).filter(Boolean),
      aggregateRating: game.averageRating && game.externalRatingCount
        ? { '@type': 'AggregateRating', ratingValue: game.averageRating, bestRating: 10, ratingCount: game.externalRatingCount }
        : undefined
    }
  }
}

// a "</script>" inside a game's text would end the tag early
const toScriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c')

export function renderGamePage(shell: string, requestedSlug: string, game: GameRecord, origin: string): string {
  const { jsonLd, ...head } = buildGameSeo(game, origin)
  const cover = game.banner || game.image
  const details = [game.year, ...(game.supportedPlatforms || game.platform || []).slice(0, 4)].filter(Boolean).join(', ')

  const extra = [
    cover ? `<link rel="preload" as="image" href="${escapeHtml(cover)}" />` : '',
    `<script data-rh="true" type="application/ld+json">${toScriptJson(jsonLd)}</script>`,
    `<script type="application/json" id="served-game">${toScriptJson({ requestedSlug, game })}</script>`
  ].filter(Boolean).join('\n  ')

  // looks like the top of the real page, which replaces it as soon as the app has loaded
  const content = `<main style="min-height:100vh;display:flex;align-items:center;background:#06060f;color:#f0f0ff;font-family:'Outfit',system-ui,sans-serif">
    <div style="width:100%;max-width:1400px;margin:0 auto;padding:11rem clamp(1.5rem,5vw,5rem) 5rem">
      <p style="font-size:13px;color:#a5a5c4;margin:0 0 18px">${escapeHtml(details)}</p>
      <h1 style="font-size:clamp(3.5rem,7vw,6.5rem);font-weight:900;line-height:.9;letter-spacing:-.04em;margin:0 0 18px">${escapeHtml(game.title)}</h1>
      <p style="font-size:13px;color:#a5a5c4;margin:0 0 24px">${escapeHtml((game.genre || []).join(', '))}</p>
      <p style="font-size:15px;line-height:1.75;color:#a5a5c4;max-width:520px;margin:0 0 32px">${escapeHtml(head.description)}</p>
      <p style="font-size:14px;margin:0"><a href="/games" style="color:#1fd7ff">All games</a> <a href="/deals" style="color:#1fd7ff;margin-left:16px">Deals</a></p>
    </div>
  </main>`

  return withHead(shell, head, extra).replace('<div id="root"></div>', () => `<div id="root">${content}</div>`)
}
