import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { WebSocketServer, WebSocket } from 'ws'
import { Rooms, type Client } from './rooms'

export interface AppConfig {
  /** Origines autorisées, séparées par des virgules ; vide = toutes. `*` accepté dans un nom d'hôte. */
  origins?: string
  /** Dossier du client compilé, servi si présent. */
  staticDir?: string
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
}

export function originAllowed(origin: string | undefined, list: string): boolean {
  const rules = list.split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean)
  if (!rules.length) return true
  if (!origin) return false
  return rules.some(r => new RegExp('^' + r.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[a-z0-9-]+') + '$', 'i').test(origin))
}

export function createApp(config: AppConfig = {}) {
  const rooms = new Rooms()
  const root = config.staticDir ? resolve(config.staticDir) : ''

  const http = createServer((req: IncomingMessage, res: ServerResponse) => {
    let path = '/'
    try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname) } catch { res.writeHead(400).end(); return }
    if (path === '/health') {
      res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' })
      res.end(JSON.stringify({ ok: true, salons: rooms.map.size }))
      return
    }
    if (root && existsSync(root) && (req.method === 'GET' || req.method === 'HEAD')) {
      let file = join(root, normalize(path))
      if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403).end(); return }
      if (!existsSync(file) || !statSync(file).isFile()) file = join(root, 'index.html')
      res.writeHead(200, {
        'content-type': MIME[extname(file)] ?? 'application/octet-stream',
        'cache-control': file.includes(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
      })
      if (req.method === 'HEAD') res.end()
      else createReadStream(file).pipe(res)
      return
    }
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }).end('Serveur Noctiluque en marche.')
  })

  const wss = new WebSocketServer({
    server: http, maxPayload: 4096,
    verifyClient: ({ origin }: { origin?: string }) => originAllowed(origin, config.origins ?? ''),
  })
  const alive = new WeakSet<WebSocket>()

  wss.on('connection', ws => {
    const client: Client = {
      room: null, seat: 0,
      send: msg => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)) },
    }
    alive.add(ws)
    // Limite simple : 30 messages d'avance, 10 par seconde ensuite.
    let tokens = 30, last = Date.now()
    ws.on('message', data => {
      alive.add(ws)
      const now = Date.now()
      tokens = Math.min(30, tokens + (now - last) / 100); last = now
      if (--tokens < 0) return ws.close(1008, 'Trop de messages')
      let msg: unknown
      try { msg = JSON.parse(data.toString()) } catch { return }
      try { rooms.handle(client, msg) } catch (e) { console.error('Erreur de traitement', e) }
    })
    ws.on('pong', () => alive.add(ws))
    ws.on('close', () => rooms.drop(client))
    ws.on('error', () => ws.terminate())
  })

  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.has(ws)) { ws.terminate(); continue }
      alive.delete(ws); ws.ping()
    }
    rooms.sweep()
  }, 30_000)

  return {
    http, rooms,
    close: () => new Promise<void>(done => {
      clearInterval(beat)
      for (const ws of wss.clients) ws.terminate()
      wss.close(() => http.close(() => done()))
    }),
  }
}
