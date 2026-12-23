import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { pieceSet, randomLayout } from '../../shared/src/engine'
import type { Seat } from '../../shared/src/match'
import type { Reply } from '../../shared/src/protocol'
import { serveApi } from '../src/http'
import { ABSENCE_MS, handle } from '../src/rooms'
import { MemoryStore, RedisStore, storeFromEnv, type Store } from '../src/store'

const options = { meduse: true, encre: true, assist: true }

/** Imite l'API REST d'Upstash pour les quatre commandes utilisées. */
let fake: Server, url = ''
beforeAll(async () => {
  const db = new Map<string, string>()
  fake = createServer(async (req, res) => {
    let b = ''; for await (const c of req) b += c
    const [cmd, ...a] = JSON.parse(b) as string[]
    let result: unknown = null
    if (req.headers.authorization !== 'Bearer cle') { res.writeHead(401).end('{"error":"WRONGPASS"}'); return }
    if (cmd === 'GET') result = db.get(a[0]) ?? null
    if (cmd === 'SET' && !db.has(a[0])) { db.set(a[0], a[1]); result = 'OK' }
    if (cmd === 'DEL') result = Number(db.delete(a[0]))
    if (cmd === 'EVAL') { result = Number(db.get(a[2]) === a[3]); if (result) db.set(a[2], a[4]) }
    res.end(JSON.stringify({ result }))
  })
  await new Promise<void>(r => fake.listen(0, r))
  url = `http://localhost:${(fake.address() as AddressInfo).port}`
})
afterAll(() => { fake.close() })

async function duel(store: Store) {
  const a = await handle({ m: 'create', name: 'Ada', options }, store)
  const code = a.state!.code
  const b = await handle({ m: 'join', code: code.toLowerCase(), name: '<b>Bob</b>' }, store)
  const t = [{ code, token: a.token! }, { code, token: b.token! }]
  const l = [randomLayout(pieceSet(options)), randomLayout(pieceSet(options))]
  // Les deux joueurs valident au même instant : aucune des deux écritures ne doit se perdre.
  await Promise.all([0, 1].map(i => handle({ m: 'act', ...t[i], action: { a: 'place', layout: l[i] } }, store)))
  const s = (await handle({ m: 'sync', ...t[0] }, store)).state!
  expect(s.view!.phase).toBe('jeu')
  return { t, l, code, turn: s.view!.turn, other: (s.view!.turn ? 0 : 1) as Seat }
}

for (const kind of ['mémoire', 'Redis']) describe(`salons (${kind})`, () => {
  const make = () => (kind === 'Redis' ? new RedisStore(url, 'cle') : new MemoryStore())

  it('mène une partie complète, secrète, puis une revanche', async () => {
    const store = make()
    const { t, l, turn, other } = await duel(store)
    const seen = (await handle({ m: 'sync', ...t[0] }, store)).state!
    expect(seen.view!.seats[1].layout).toBeNull()
    expect(seen.players[1]!.name).toBe('bBob/b')
    expect(JSON.stringify(seen)).not.toContain(t[1].token)
    expect((await handle({ m: 'act', ...t[other], action: { a: 'ray', port: 1 } }, store)).error).toMatch(/tour/)
    await handle({ m: 'act', ...t[turn], action: { a: 'ray', port: 1 } }, store)
    const end = await handle({ m: 'act', ...t[other], action: { a: 'guess', layout: l[turn] } }, store)
    expect(end.state!.view!.winner).toBe(other)
    await Promise.all(t.map(x => handle({ m: 'rematch', ...x }, store)))
    const again = (await handle({ m: 'sync', ...t[0] }, store)).state!
    expect([again.round, again.view!.phase]).toEqual([2, 'placement'])
  })

  it('ne renvoie que les nouveautés et refuse un mauvais jeton ou un troisième joueur', async () => {
    const store = make()
    const { t, code } = await duel(store)
    const s = (await handle({ m: 'sync', ...t[0] }, store)).state!
    expect(await handle({ m: 'sync', ...t[0], since: s.stamp }, store)).toEqual({ same: true })
    expect((await handle({ m: 'sync', code, token: 'x'.repeat(24) }, store)).closed).toBeTruthy()
    expect((await handle({ m: 'join', code, name: 'C' }, store)).closed).toMatch(/complet/)
  })

  it('partage le nombre de créatures situées, sans leur emplacement', async () => {
    const store = make()
    const { t } = await duel(store)
    await handle({ m: 'sync', ...t[0], located: 3 }, store)
    await handle({ m: 'sync', ...t[0], located: 99 }, store)
    const seen = (await handle({ m: 'sync', ...t[1] }, store)).state!.view!
    expect(seen.seats[0].located).toBe(3)
    expect(seen.seats[0].layout).toBeNull()
  })

  it('signale une absence, puis déclare forfait', async () => {
    const store = make()
    const { t } = await duel(store)
    const away = (await handle({ m: 'sync', ...t[1] }, store, Date.now() + 60_000)).state!
    expect([away.players[0]!.online, away.view!.phase]).toEqual([false, 'jeu'])
    const end = (await handle({ m: 'sync', ...t[1] }, store, Date.now() + ABSENCE_MS + 5000)).state!
    expect([end.view!.winner, end.view!.reason]).toEqual([1, 'absence'])
  })

  it('un départ donne la victoire, deux départs effacent le salon', async () => {
    const store = make()
    const { t } = await duel(store)
    await handle({ m: 'leave', ...t[0] }, store)
    expect((await handle({ m: 'sync', ...t[1] }, store)).state!.view!.winner).toBe(1)
    await handle({ m: 'leave', ...t[1] }, store)
    expect((await handle({ m: 'sync', ...t[1] }, store)).closed).toBeTruthy()
  })
})

describe('HTTP', () => {
  it('rejette proprement les demandes absurdes et l’absence de base', async () => {
    let store: Store | null = new MemoryStore()
    const s = createServer((q, r) => void serveApi(q, r, store))
    await new Promise<void>(r => s.listen(0, r))
    const at = `http://localhost:${(s.address() as AddressInfo).port}`
    const post = (body: string) => fetch(at, { method: 'POST', body })
    expect((await post('{oops')).status).toBe(400)
    expect((await post('x'.repeat(5000))).status).toBe(413)
    for (const b of ['null', '[]', '{"m":"act","code":"../x"}', '{"m":"sync"}']) expect((await (await post(b)).json() as Reply).closed).toBeTruthy()
    store = null
    expect((await post('{}')).status).toBe(503)
    s.close()
  })
  it('lit les deux jeux de variables', () => {
    expect(storeFromEnv({})).toBeNull()
    expect(storeFromEnv({ KV_REST_API_URL: 'u', KV_REST_API_TOKEN: 't' })).toBeTruthy()
    expect(storeFromEnv({ UPSTASH_REDIS_REST_URL: 'u', UPSTASH_REDIS_REST_TOKEN: 't' })).toBeTruthy()
  })
})
