import { renderGamePage } from '../src/lib/gamePageHtml.js'

const API_PATIENCE_MS = 4000
const TEN_MINUTES = 600
const DAY = 86400

// vercel runs this for /games/:slug, so the first html already has the game in it
export async function GET(request: Request): Promise<Response> {
  const { origin, searchParams } = new URL(request.url)
  const slug = searchParams.get('slug') || ''
  // preview deployments are behind a vercel login, which is kept in a cookie
  const headers = { cookie: request.headers.get('cookie') || '' }

  const [shell, answer] = await Promise.all([
    fetch(`${origin}/index.html`, { headers }).then((page) => page.text()),
    fetch(`${origin}/api/games/${encodeURIComponent(slug)}`, { headers, signal: AbortSignal.timeout(API_PATIENCE_MS) }).catch(() => null)
  ])

  if (!answer?.ok) {
    // the app then asks the api itself and shows its own message
    return new Response(shell, {
      status: answer?.status === 404 ? 404 : 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
    })
  }

  return new Response(renderGamePage(shell, slug, await answer.json(), origin), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Vercel-CDN-Cache-Control': `max-age=${TEN_MINUTES}, stale-while-revalidate=${DAY}, stale-if-error=${DAY}`
    }
  })
}
