import type { IncomingMessage, ServerResponse } from 'node:http'
import { handle } from './rooms'
import type { Store } from './store'

const MAX_BODY = 4096

/** Gestionnaire HTTP commun à la fonction Vercel et au serveur Node. */
export async function serveApi(req: IncomingMessage, res: ServerResponse, store: Store | null) {
  const reply = (status: number, body: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(JSON.stringify(body))
  }
  if (req.method === 'GET') return reply(store ? 200 : 503, { ok: !!store })
  if (req.method !== 'POST') return reply(405, { error: 'Méthode non permise.' })
  if (!store) return reply(503, { error: 'Le jeu en ligne n’est pas configuré : il manque la base Redis.' })
  const chunks: Buffer[] = []
  let size = 0
  for await (const c of req) {
    size += (c as Buffer).length
    if (size > MAX_BODY) return reply(413, { error: 'Demande trop longue.' })
    chunks.push(c as Buffer)
  }
  let body: unknown
  try { body = JSON.parse(Buffer.concat(chunks).toString()) } catch { return reply(400, { error: 'Demande illisible.' }) }
  try { reply(200, await handle(body, store)) } catch (e) {
    console.error(e)
    reply(500, { error: 'Le serveur a rencontré un problème.' })
  }
}
