import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'path'

interface FakeResponse {
  status: number
  contentType: string
  body: string
}

interface FakeModule {
  createFakeImmich: (
    seed: unknown[],
    extras: { albums: unknown[]; people: unknown[] }
  ) => { handle: (method: string, url: string, body: unknown) => FakeResponse; requests: unknown[] }
  demoAssets: () => unknown[]
  DEMO_ALBUM: unknown
  DEMO_PERSON: unknown
}

// `npm run dev:fake`: answers /api with the in-memory Immich of mock/fakeImmich.ts and announces
// it like the Docker image does (proxy on, fixed Immich URL). GET /__fake/requests lists what the
// app sent. Never part of a build.
function fakeImmich(): Plugin {
  return {
    name: 'fake-immich',
    apply: 'serve',
    configureServer(server) {
      if (process.env.FAKE_IMMICH !== '1') return
      let fake: ReturnType<FakeModule['createFakeImmich']> | null = null
      const load = async () => {
        if (fake) return fake
        const mod = (await server.ssrLoadModule('/mock/fakeImmich.ts')) as FakeModule
        fake = mod.createFakeImmich(mod.demoAssets(), { albums: [mod.DEMO_ALBUM], people: [mod.DEMO_PERSON] })
        return fake
      }
      server.middlewares.use(async (req, res, next) => {
        const url = req.url ?? '/'
        if (url === '/config.js') {
          res.setHeader('Content-Type', 'application/javascript')
          res.end('window.__IMMICH_SWIPE__ = { proxy: true, serverUrl: "https://immich.example.com" };\n')
          return
        }
        if (url === '/__fake/requests') {
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify((await load()).requests))
          return
        }
        if (!url.startsWith('/api/')) return next()
        const chunks: Buffer[] = []
        for await (const chunk of req) chunks.push(chunk as Buffer)
        const text = Buffer.concat(chunks).toString('utf8')
        const response = (await load()).handle(req.method ?? 'GET', url, text ? JSON.parse(text) : undefined)
        res.statusCode = response.status
        res.setHeader('Content-Type', response.contentType)
        res.end(response.body)
      })
    },
  }
}

export default defineConfig({
  plugins: [vue(), tailwindcss(), fakeImmich()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 5173,
    host: true,
  },
})
