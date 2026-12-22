/** Serveur Node autonome : développement local, ou hébergement ailleurs que sur Vercel. */
import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { serveApi } from './http'
import { MemoryStore, storeFromEnv } from './store'

const store = storeFromEnv(process.env) ?? new MemoryStore()
const root = fileURLToPath(new URL('../../client/dist', import.meta.url))
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
}
const port = Number(process.env.PORT ?? 3001)
createServer((req, res) => {
  let path: string
  try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname) } catch { res.writeHead(400).end(); return }
  if (path === '/api/salon') return void serveApi(req, res, store)
  let file = join(root, normalize(path))
  if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403).end(); return }
  if (!existsSync(file) || !statSync(file).isFile()) file = join(root, 'index.html')
  if (!existsSync(file)) { res.writeHead(404).end('Client non compilé : npm run build'); return }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' })
  createReadStream(file).pipe(res)
}).listen(port, () => console.log(`Noctiluque : http://localhost:${port}`))
