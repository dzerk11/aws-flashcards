import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env }
  // With Cognito configured, decks come from the API: keep the card files out of the bundle.
  const usesApi = !!env.VITE_COGNITO_CLIENT_ID
  return {
    plugins: [vue(), tailwindcss(), localSourcePages()],
    resolve: {
      alias: {
        '@local-decks': path.resolve(import.meta.dirname, usesApi ? './src/lib/localDecks.stub.ts' : './src/lib/localDecks.ts'),
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },
  }
})

/**
 * Dev only: serves /api/source/<deck>/<page> from sources/ (made by scripts/render-source.sh),
 * the same URL the API Lambda answers in production.
 */
function localSourcePages(): Plugin {
  return {
    name: 'local-source-pages',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/source/', (req, res, next) => {
        const m = req.url?.match(/^\/([\w-]+)\/(\d+)$/)
        if (!m) return next()
        const file = path.resolve(import.meta.dirname, 'sources', m[1], `p${m[2].padStart(3, '0')}.png`)
        if (!existsSync(file)) {
          res.statusCode = 404
          return res.end('Page not rendered: run scripts/render-source.sh')
        }
        res.setHeader('content-type', 'image/png')
        res.end(readFileSync(file))
      })
    },
  }
}
