import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/** Em `npm run dev`, serve as funções de /api (as mesmas da Vercel) direto pelo Vite. */
function apiLocal(): Plugin {
  return {
    name: 'api-local',
    configureServer(server) {
      Object.assign(process.env, loadEnv('development', process.cwd(), ''))
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        if (!url.pathname.startsWith('/api/')) return next()
        try {
          const mod = await server.ssrLoadModule(`/api/${url.pathname.slice(5)}.ts`)
          // Como na Vercel: o corpo JSON chega já lido em req.body
          let corpo: unknown
          if (req.method === 'POST') {
            const partes: Buffer[] = []
            for await (const p of req) partes.push(p as Buffer)
            const texto = Buffer.concat(partes).toString()
            try { corpo = JSON.parse(texto) } catch { corpo = texto }
          }
          const r = Object.assign(res, {
            status(c: number) { res.statusCode = c; return r },
            send(b: string) { res.end(b) },
            json(b: unknown) { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(b)) },
          })
          await mod.default(Object.assign(req, { query: Object.fromEntries(url.searchParams), body: corpo }), r)
        } catch (e) {
          res.statusCode = 500
          res.end(String(e))
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [
    apiLocal(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'brand/*.svg', 'fonts/*.woff2'],
      manifest: {
        name: 'MI Content Manager',
        short_name: 'MI Content',
        description: 'Agenda, demandas e conteúdo da Memórias Idôneas.',
        lang: 'pt-BR',
        start_url: '/',
        display: 'standalone',
        background_color: '#111314',
        theme_color: '#111314',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Android: compartilhar um link do Instagram/TikTok direto para o app
        share_target: {
          action: '/captura',
          method: 'GET',
          params: { title: 'title', text: 'text', url: 'url' },
        },
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
})
