import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

import { withHead } from './src/lib/pageHead'
import { PAGE_META } from './src/lib/pageMeta'

const SITE = 'https://playwise-production.vercel.app'

// gives /deals, /news and the others their own html file, so link previews and search engines see the right title
function pageHtml(): Plugin {
  return {
    name: 'page-html',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const index = bundle['index.html']
      if (index?.type !== 'asset') return
      for (const [path, meta] of Object.entries(PAGE_META)) {
        if (path === '/') continue
        const source = withHead(String(index.source), { ...meta, url: SITE + path, image: `${SITE}/og-image.png` })
        this.emitFile({ type: 'asset', fileName: `${path.slice(1)}/index.html`, source })
      }
    }
  }
}

export default defineConfig({
  plugins: [react(), pageHtml()],
  server: {
    port: 3456,
    open: true,
    proxy: {
      '/api': 'http://localhost:4000'
    }
  },
  build: {
    outDir: 'dist',
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'sentry': ['@sentry/react']
        }
      }
    }
  }
})
