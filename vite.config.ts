import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env }
  // With Cognito configured, decks come from the API: keep the card files out of the bundle.
  const usesApi = !!env.VITE_COGNITO_CLIENT_ID
  return {
    plugins: [vue(), tailwindcss(), localSourcePages(), ...(usesApi ? [] : [localSpeech(), localPronounce()])],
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

/**
 * Dev only, without sign-in: answers POST /api/speak like the API Lambda, calling Amazon Polly with
 * the local AWS credentials. Without credentials it answers 503 and the app uses the browser's voice.
 */
function localSpeech(): Plugin {
  return {
    name: 'local-speech',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/speak', async (req, res) => {
        const send = (status: number, body: Buffer | string, type = 'application/json') => {
          res.statusCode = status
          res.setHeader('content-type', type)
          res.end(body)
        }
        if (req.method !== 'POST') return send(405, '{"error":"POST only"}')
        let raw = ''
        for await (const chunk of req) raw += chunk
        // Loaded here, not at the top, so the dev server starts without the AWS SDK loaded.
        const speak = await import(pathToFileURL(path.resolve(import.meta.dirname, 'api/speak.mjs')).href)
        try {
          send(200, await speak.synthesize(speak.buildSsml(JSON.parse(raw))), 'audio/mpeg')
        } catch (e) {
          const err = e as { status?: number; message?: string }
          send(err.status ?? 503, JSON.stringify({ error: err.message ?? 'Polly unavailable' }))
        }
      })
    },
  }
}

/**
 * Dev only, without sign-in: answers POST /api/pronounce/<deck> like the API Lambda, with the Azure key
 * from the environment (AZURE_SPEECH_KEY, AZURE_SPEECH_REGION). Local decks aren't on the server, so the
 * text shown in the app is the reference. Without a key it answers 503 and the app uses a stub.
 */
function localPronounce(): Plugin {
  return {
    name: 'local-pronounce',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/pronounce/', async (req, res) => {
        const send = (status: number, body: unknown) => {
          res.statusCode = status
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify(body))
        }
        if (req.method !== 'POST') return send(405, { error: 'POST only' })
        if (!process.env.AZURE_SPEECH_KEY || !process.env.AZURE_SPEECH_REGION) return send(503, { error: 'No Azure key in the environment' })
        let raw = ''
        for await (const chunk of req) raw += chunk
        const pron = await import(pathToFileURL(path.resolve(import.meta.dirname, 'api/pronounce.mjs')).href)
        try {
          const body = JSON.parse(raw)
          const wav = Buffer.from(String(body.audio ?? ''), 'base64')
          pron.checkWav(wav)
          send(200, await pron.assess(wav, pron.referenceText(undefined, body)))
        } catch (e) {
          const err = e as { status?: number; message?: string }
          send(err.status ?? 500, { error: err.message ?? 'Scoring failed' })
        }
      })
    },
  }
}
