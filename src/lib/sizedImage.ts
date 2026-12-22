const RESIZE_PARAMS: Record<string, (width: number) => string> = {
  'cdn1.epicgames.com': (width) => `w=${width}&resize=1&quality=medium`,
  'store-images.s-microsoft.com': (width) => `w=${width}&q=80`,
}

// these stores send the original upload, up to 3 MB, unless asked for a smaller one
export function sizedImage(url: string | null | undefined, width: number): string | null {
  if (!url) return null
  const params = RESIZE_PARAMS[url.split('/')[2]]
  return params ? `${url.split('?')[0]}?${params(width)}` : url
}
