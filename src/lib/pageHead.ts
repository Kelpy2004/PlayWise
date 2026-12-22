export interface PageHead {
  title: string
  description: string
  url: string
  image: string
  type?: string
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

// data-rh lets react-helmet replace these once the app runs
export function withHead(shell: string, { title, description, url, image, type = 'website' }: PageHead, extra = ''): string {
  const meta = (kind: 'name' | 'property', key: string, content: string) =>
    `<meta data-rh="true" ${kind}="${key}" content="${escapeHtml(content)}" />`

  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    meta('name', 'description', description),
    `<link data-rh="true" rel="canonical" href="${escapeHtml(url)}" />`,
    meta('property', 'og:site_name', 'PlayWise'),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta('property', 'og:type', type),
    meta('property', 'og:url', url),
    meta('property', 'og:image', image),
    meta('name', 'twitter:card', 'summary_large_image'),
    extra
  ].filter(Boolean)

  return shell
    .replace(/\s*<title>.*?<\/title>/s, '')
    .replace(/\s*<meta data-rh="true"[^>]*>/g, '')
    .replace('</head>', () => `  ${tags.join('\n  ')}\n</head>`)
}
