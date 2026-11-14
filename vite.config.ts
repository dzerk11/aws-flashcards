import path from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env }
  // With Cognito configured, decks come from the API: keep the card files out of the bundle.
  const usesApi = !!env.VITE_COGNITO_CLIENT_ID
  return {
    plugins: [vue(), tailwindcss()],
    resolve: {
      alias: {
        '@local-decks': path.resolve(import.meta.dirname, usesApi ? './src/lib/localDecks.stub.ts' : './src/lib/localDecks.ts'),
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },
  }
})
