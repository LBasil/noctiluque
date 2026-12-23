import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import type { GameOptions } from '../../shared/src/engine'
import { Match, parseLayout, type Action, type Seat } from '../../shared/src/match'
import type { Reply, RoomState } from '../../shared/src/protocol'
import type { Store } from './store'

interface Player { name: string; token: string; seen: number }
interface Room {
  code: string; options: GameOptions; players: [Player | null, Player | null]; match: string | null
  round: number; first: Seat; rematch: [boolean, boolean]; rev: number
}

/** Sans I ni O, pour éviter les confusions à la dictée. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
export const ABSENCE_MS = 5 * 60_000
const ONLINE_MS = 40_000
/** On ne réécrit la présence que de temps en temps, pour économiser la base. */
const SEEN_MS = 15_000

const key = (code: string) => 'salon:' + code
type Raw = Record<string, unknown>

const cleanName = (n: unknown) =>
  (typeof n === 'string' ? n.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16) : '') || 'Plongeur'
const cleanCode = (c: unknown) => (typeof c === 'string' && /^[A-Za-z]{4}$/.test(c) ? c.toUpperCase() : '')
const cleanOptions = (o: unknown): GameOptions => {
  const r = (o && typeof o === 'object' ? o : {}) as Raw
  return { meduse: r.meduse === true, encre: r.encre === true, assist: r.assist === true, sonde: r.sonde === true }
}
function cleanAction(raw: unknown): Action | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Raw
  switch (r.a) {
    case 'place': case 'guess': {
      const layout = parseLayout(r.layout)
      return layout && { a: r.a, layout }
    }
    case 'ray': return typeof r.port === 'number' ? { a: 'ray', port: r.port } : null
    case 'cell': return typeof r.cell === 'number' ? { a: 'cell', cell: r.cell } : null
    case 'unplace': case 'pass': case 'resign': return { a: r.a }
    default: return null
  }
}
function sameToken(a: string, b: unknown) {
  if (typeof b !== 'string') return false
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}
const newPlayer = (name: unknown, now: number): Player => ({ name: cleanName(name), token: randomBytes(18).toString('base64url'), seen: now })

function start(room: Room) {
  room.match = new Match(room.options, [room.players[0]!.name, room.players[1]!.name], room.first).save()
  room.first = room.first ? 0 : 1
  room.round++
  room.rematch = [false, false]
}

function stateFor(room: Room, you: Seat, now: number): RoomState {
  const online = room.players.map(p => !!p && now - p.seen < ONLINE_MS)
  return {
    code: room.code, you, rev: room.rev, stamp: `${room.rev}.${Number(online[0])}${Number(online[1])}`,
    round: room.round, options: room.options, rematch: room.rematch,
    players: room.players.map((p, i) => p && { name: p.name, online: online[i] }),
    view: room.match ? Match.restore(room.match).view(you) : null,
  }
}

/** Traite une requête. Sans état : tout est relu puis réécrit dans le stockage. */
export async function handle(raw: unknown, store: Store, now = Date.now()): Promise<Reply> {
  const msg = (raw && typeof raw === 'object' ? raw : {}) as Raw

  if (msg.m === 'create') {
    const player = newPlayer(msg.name, now)
    for (let i = 0; i < 20; i++) {
      const code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('')
      const room: Room = {
        code, options: cleanOptions(msg.options), players: [player, null], match: null, round: 0,
        first: randomInt(2) as Seat, rematch: [false, false], rev: 1,
      }
      if (await store.create(key(code), JSON.stringify(room))) return { token: player.token, state: stateFor(room, 0, now) }
    }
    return { error: 'Aucun code libre, réessayez.' }
  }

  const code = cleanCode(msg.code)
  if (!code) return { closed: 'Ce code n’est pas valide.' }

  // Si l'autre joueur écrit au même moment, on relit et on recommence.
  for (let i = 0; i < 8; i++) {
    const old = await store.get(key(code))
    if (old === null) return { closed: msg.m === 'join' ? 'Ce salon n’existe pas ou plus. Vérifiez le code.' : 'Cette partie n’est plus disponible.' }
    const room = JSON.parse(old) as Room
    const save = () => store.swap(key(code), old, JSON.stringify(room))

    if (msg.m === 'join') {
      const seat = (room.players[0] ? (room.players[1] ? -1 : 1) : 0) as Seat | -1
      if (seat < 0) return { closed: 'Ce salon est déjà complet.' }
      const player = newPlayer(msg.name, now)
      room.players[seat as Seat] = player
      if (room.players[0] && room.players[1]) start(room)
      room.rev++
      if (await save()) return { token: player.token, state: stateFor(room, seat as Seat, now) }
      continue
    }

    const seat = room.players.findIndex(p => p && sameToken(p.token, msg.token)) as Seat | -1
    if (seat < 0) return { closed: 'Cette partie n’est plus disponible.' }
    const me = room.players[seat as Seat]!, other: Seat = seat ? 0 : 1
    let changed = false, touch = false, error: string | undefined

    if (now - me.seen > SEEN_MS) { me.seen = now; touch = true }
    const match = room.match ? Match.restore(room.match) : null

    if (msg.m === 'act') {
      const action = cleanAction(msg.action)
      if (!match) error = 'La partie n’a pas commencé.'
      else {
        error = (action ? match.act(seat as Seat, action) : 'Action invalide.') ?? undefined
        if (!error) { room.match = match.save(); changed = true }
      }
    } else if (msg.m === 'rematch') {
      if (match?.phase === 'fin' && room.players[other] && !room.rematch[seat as Seat]) {
        room.rematch[seat as Seat] = true; changed = true
        if (room.rematch[other]) start(room)
      }
    } else if (msg.m === 'leave') {
      room.players[seat as Seat] = null
      if (!room.players[other]) { await store.del(key(code)); return {} }
      if (match && match.phase !== 'fin') { match.act(seat as Seat, { a: 'resign' }); room.match = match.save() }
      changed = true
    } else if (msg.m !== 'sync') return { error: 'Demande inconnue.' }

    if (msg.m === 'sync' && match && typeof msg.located === 'number' && match.setLocated(seat as Seat, msg.located)) { room.match = match.save(); changed = true }
    const foe = room.players[other]
    if (msg.m === 'sync' && match && match.phase !== 'fin' && foe && now - foe.seen > ABSENCE_MS) {
      match.end(seat as Seat, 'absence'); room.match = match.save(); changed = true
    }
    if (changed) room.rev++
    if ((changed || touch) && !(await save())) continue
    if (msg.m === 'leave') return {}
    const state = stateFor(room, seat as Seat, now)
    return !error && msg.m === 'sync' && msg.since === state.stamp ? { same: true } : { state, error }
  }
  return { error: 'Le salon est très sollicité, réessayez.' }
}
