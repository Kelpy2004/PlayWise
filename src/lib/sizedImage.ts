const RESIZE_PARAMS: Record<string, (width: number) => string> = {
  'cdn1.epicgames.com': (width) => `w=${width}&resize=1&quality=medium`,
  'store-images.s-microsoft.com': (width) => `w=${width}&q=80`,
}

// these hosts have no smaller copies, so vercel makes one (allowed hosts and widths are in vercel.json)
const RESIZED_BY_VERCEL = new Set(['clan.akamai.steamstatic.com', 'blogs.nvidia.com'])

// these stores send the original upload, up to 3 MB, unless asked for a smaller one
export function sizedImage(url: string | null | undefined, width: number): string | null {
  if (!url) return null
  const host = url.split('/')[2]
  if (RESIZED_BY_VERCEL.has(host)) return `/_vercel/image?url=${encodeURIComponent(url)}&w=${width}&q=75`
  const params = RESIZE_PARAMS[host]
  return params ? `${url.split('?')[0]}?${params(width)}` : url
}

// vercel's resizer has a monthly limit and doesn't exist on localhost
export function showOriginal(picture: HTMLImageElement) {
  const original = new URL(picture.src).searchParams.get('url')
  if (original) picture.src = original
}
