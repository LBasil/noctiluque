import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AddressInfo } from 'node:net'
import { WebSocket } from 'ws'
import { createApp, originAllowed } from '../src/app'
import { ABSENCE_MS } from '../src/rooms'
import { pieceSet, randomLayout } from '../../shared/src/engine'
import type { RoomState, ServerMsg } from '../../shared/src/protocol'

let app: ReturnType<typeof createApp>
let url = ''
beforeEach(async () => {
  app = createApp()
  await new Promise<void>(r => app.http.listen(0, r))
  url = `ws://localhost:${(app.http.address() as AddressInfo).port}`
})
afterEach(() => app.close())

class Bot {
  got: ServerMsg[] = []
  constructor(readonly ws: WebSocket) { ws.on('message', d => this.got.push(JSON.parse(d.toString()))) }
  static async open() {
    const ws = new WebSocket(url)
    const bot = new Bot(ws)
    await new Promise(r => ws.once('open', r))
    return bot
  }
  say(m: unknown) { this.ws.send(JSON.stringify(m)) }
  async until<T extends ServerMsg['m']>(m: T, ok: (x: Extract<ServerMsg, { m: T }>) => boolean = () => true) {
    for (let i = 0; i < 200; i++) {
      const hit = this.got.findLast(x => x.m === m && ok(x as Extract<ServerMsg, { m: T }>))
      if (hit) return hit as Extract<ServerMsg, { m: T }>
      await new Promise(r => setTimeout(r, 10))
    }
    throw new Error('rien reçu : ' + m)
  }
}
const options = { meduse: true, encre: true, assist: true }

async function duel() {
  const a = await Bot.open(), b = await Bot.open()
  a.say({ m: 'create', name: 'Ada', options })
  const { code, token } = await a.until('joined')
  b.say({ m: 'join', code: code.toLowerCase(), name: '<b>Bob</b>' })
  await b.until('room', r => !!r.view)
  const la = randomLayout(pieceSet(options)), lb = randomLayout(pieceSet(options))
  a.say({ m: 'act', action: { a: 'place', layout: la } })
  b.say({ m: 'act', action: { a: 'place', layout: lb } })
  const s = await a.until('room', r => r.view?.phase === 'jeu')
  return { a, b, la, lb, code, token, turn: s.view!.turn }
}

describe('serveur', () => {
  it('mène une partie complète, secrète, puis une revanche', async () => {
    const { a, b, la, lb, turn } = await duel()
    const bots = [a, b], layouts = [la, lb]
    const second = turn ? 0 : 1
    expect((await a.until('room')).view!.seats[1].layout).toBeNull()
    expect((await b.until('room')).players[1]!.name).toBe('bBob/b')
    bots[second].say({ m: 'act', action: { a: 'ray', port: 1 } })
    expect((await bots[second].until('error')).text).toMatch(/tour/)
    bots[turn].say({ m: 'act', action: { a: 'ray', port: 1 } })
    await bots[second].until('room', r => r.view?.turn === second)
    bots[second].say({ m: 'act', action: { a: 'guess', layout: layouts[turn] } })
    const end = await a.until('room', r => r.view?.phase === 'fin')
    expect(end.view!.winner).toBe(second)
    expect(end.view!.seats[1].layout).toEqual(lb)
    a.say({ m: 'rematch' }); b.say({ m: 'rematch' })
    const again = await a.until('room', r => r.round === 2)
    expect(again.view!.phase).toBe('placement')
  })

  it('permet de reprendre sa place après une coupure, pas celle d’un autre', async () => {
    const { a, b, code, token } = await duel()
    a.ws.close()
    await b.until('room', r => r.players[0]?.online === false)
    const thief = await Bot.open()
    thief.say({ m: 'resume', code, token: 'x'.repeat(token.length) })
    await thief.until('closed')
    const back = await Bot.open()
    back.say({ m: 'resume', code, token })
    const s = await back.until('room') as RoomState
    expect(s.you).toBe(0)
    expect(s.view!.phase).toBe('jeu')
  })

  it('déclare forfait un joueur absent trop longtemps et refuse un troisième', async () => {
    const { a, b, code } = await duel()
    const c = await Bot.open()
    c.say({ m: 'join', code, name: 'C' })
    expect((await c.until('closed')).text).toMatch(/complet/)
    a.ws.close()
    await b.until('room', r => r.players[0]?.online === false)
    app.rooms.sweep(Date.now() + ABSENCE_MS + 1000)
    expect((await b.until('room', r => r.view!.phase === 'fin')).view!.winner).toBe(1)
  })

  it('survit aux messages absurdes', async () => {
    const a = await Bot.open()
    a.ws.send('{oops'); a.say(null); a.say({ m: 'act', action: { a: 'ray', port: 1e9 } }); a.say({ m: 'create', name: 5, options: 'x' })
    await a.until('joined')
    a.say({ m: 'ping' })
    await a.until('pong')
  })

  it('filtre les origines', () => {
    expect(originAllowed('https://x.app', '')).toBe(true)
    expect(originAllowed('https://noctiluque-git-main.vercel.app', 'https://noctiluque*.vercel.app')).toBe(true)
    expect(originAllowed('https://noctiluque.vercel.app', 'https://noctiluque.vercel.app/')).toBe(true)
    expect(originAllowed('https://evil.com', 'https://noctiluque.vercel.app')).toBe(false)
  })
})
