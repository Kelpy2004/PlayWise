const { env } = require('../lib/env')
const { loadGames } = require('./gameCatalog')

const CACHE_TTL_MS = 10 * 60 * 1000
const STATIC_PATHS = ['/', '/games', '/deals', '/tournaments', '/news', '/open-source', '/developers', '/privacy', '/terms', '/cookies']

let cachedSitemap = null
let cachedAt = 0
let cachedOrigin = null

function buildSiteOrigin(req) {
  if (env.APP_ORIGIN) return env.APP_ORIGIN.replace(/\/+$/, '')
  return `${req.protocol}://${req.get('host')}`
}

function escapeXml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

async function buildSitemapXml(req) {
  const origin = buildSiteOrigin(req)
  const isFresh = cachedSitemap && (Date.now() - cachedAt) < CACHE_TTL_MS && cachedOrigin === origin
  if (isFresh) return cachedSitemap

  const games = await loadGames()
  const urls = [
    ...STATIC_PATHS.map((path) => `${origin}${path}`),
    ...games.map((game) => `${origin}/games/${game.slug}`)
  ]

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
  ]

  for (const url of urls) {
    xml.push('  <url>')
    xml.push(`    <loc>${escapeXml(url)}</loc>`)
    xml.push('  </url>')
  }

  xml.push('</urlset>')

  cachedSitemap = xml.join('\n')
  cachedAt = Date.now()
  cachedOrigin = origin
  return cachedSitemap
}

function buildRobotsTxt(req) {
  const origin = buildSiteOrigin(req)
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /login',
    'Disallow: /register',
    `Sitemap: ${origin}/sitemap.xml`
  ].join('\n')
}

// chat apps and social sites don't run javascript, so they get the tags as plain html
function buildGamePreviewHtml(req, game) {
  const origin = buildSiteOrigin(req)
  const title = escapeXml(`${game.title} | PlayWise`)
  const description = escapeXml(game.description || game.heroTag || `Prices, reviews and system requirements for ${game.title}.`)
  const image = escapeXml(game.banner || game.image || `${origin}/og-image.png`)
  const url = escapeXml(`${origin}/games/${game.slug}`)

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${title}</title>
  <meta name="description" content="${description}" />
  <link rel="canonical" href="${url}" />
  <meta property="og:site_name" content="PlayWise" />
  <meta property="og:type" content="article" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${description}" />
  <meta property="og:image" content="${image}" />
  <meta property="og:url" content="${url}" />
  <meta name="twitter:card" content="summary_large_image" />
</head>
<body>
  <h1>${title}</h1>
  <p>${description}</p>
</body>
</html>
`
}

module.exports = {
  buildGamePreviewHtml,
  buildSitemapXml,
  buildRobotsTxt
}
