import { PAGE_META, type PagePath } from '../lib/pageMeta'
import Seo from './Seo'

export default function PageSeo({ path }: { path: PagePath }) {
  const { origin } = window.location
  return <Seo {...PAGE_META[path]} image={`${origin}/og-image.png`} url={`${origin}${path}`} />
}
