import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import type { GameOptions } from '../../shared/src/engine'
import { Match, parseLayout, type Action, type Seat } from '../../shared/src/match'
import type { RoomState, ServerMsg } from '../../shared/src/protocol'

export interface Client { send(msg: ServerMsg): void; room: Room | null; seat: Seat }
interface Player { name: string; token: string; client: Client | null; goneAt: number }

/** Sans I ni O, pour éviter les confusions à la dictée. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const MAX_ROOMS = 2000
export const ABSENCE_MS = 5 * 60_000
const EMPTY_ROOM_MS = 10 * 60_000

export interface Room {
  code: string
  options: GameOptions
  players: [Player | null, Player | null]
  match: Match | null
  round: number
  first: Seat
  rematch: [boolean, boolean]
}

export const cleanName = (n: unknown) =>
  (typeof n === 'string' ? n.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16) : '') || 'Plongeur'

const cleanOptions = (o: unknown): GameOptions => {
  const r = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>
  return { meduse: r.meduse === true, encre: r.encre === true, assist: r.assist === true }
}

function cleanAction(raw: unknown): Action | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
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

const sameToken = (a: string, b: unknown) =>
  typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b.replace(/[^\x20-\x7e]/g, '').padEnd(a.length).slice(0, a.length)))

export class Rooms {
  readonly map = new Map<string, Room>()

  handle(client: Client, raw: unknown): void {
    if (!raw || typeof raw !== 'object') return
    const msg = raw as Record<string, unknown>
    switch (msg.m) {
      case 'ping': return client.send({ m: 'pong' })
      case 'create': return this.create(client, msg)
      case 'join': return this.join(client, msg)
      case 'resume': return this.resume(client, msg)
      case 'act': return this.act(client, msg)
      case 'rematch': return this.rematch(client)
      case 'leave': return this.leave(client)
    }
  }

  private create(client: Client, msg: Record<string, unknown>) {
    this.leave(client)
    if (this.map.size >= MAX_ROOMS) return client.send({ m: 'error', text: 'Le serveur est complet, réessayez plus tard.' })
    let code: string
    do code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('')
    while (this.map.has(code))
    const room: Room = {
      code, options: cleanOptions(msg.options), players: [null, null], match: null, round: 0,
      first: randomInt(2) as Seat, rematch: [false, false],
    }
    this.map.set(code, room)
    this.sit(client, room, 0, cleanName(msg.name))
  }

  private join(client: Client, msg: Record<string, unknown>) {
    const room = this.map.get(String(msg.code ?? '').toUpperCase().slice(0, 4))
    if (!room) return client.send({ m: 'closed', text: 'Ce salon n’existe pas ou plus. Vérifiez le code.' })
    if (client.room === room) return
    if (room.players[0] && room.players[1]) return client.send({ m: 'closed', text: 'Ce salon est déjà complet.' })
    this.leave(client)
    this.sit(client, room, room.players[0] ? 1 : 0, cleanName(msg.name))
  }

  private sit(client: Client, room: Room, seat: Seat, name: string) {
    const token = randomBytes(18).toString('base64url')
    room.players[seat] = { name, token, client, goneAt: 0 }
    client.room = room; client.seat = seat
    client.send({ m: 'joined', code: room.code, token })
    if (room.players[0] && room.players[1]) this.start(room)
    this.broadcast(room)
  }

  private start(room: Room) {
    room.match = new Match(room.options, [room.players[0]!.name, room.players[1]!.name], room.first)
    room.first = room.first ? 0 : 1
    room.round++
    room.rematch = [false, false]
  }

  private resume(client: Client, msg: Record<string, unknown>) {
    const room = this.map.get(String(msg.code ?? ''))
    const seat = room?.players.findIndex(p => p && sameToken(p.token, msg.token)) ?? -1
    if (!room || seat < 0) return client.send({ m: 'closed', text: 'Cette partie n’est plus disponible.' })
    const p = room.players[seat]!
    if (p.client && p.client !== client) { p.client.room = null; p.client.send({ m: 'closed', text: 'Partie ouverte dans un autre onglet.' }) }
    p.client = client; p.goneAt = 0
    client.room = room; client.seat = seat as Seat
    this.broadcast(room)
  }

  private act(client: Client, msg: Record<string, unknown>) {
    const room = client.room
    if (!room?.match) return
    const action = cleanAction(msg.action)
    const err = action ? room.match.act(client.seat, action) : 'Action invalide.'
    if (err) client.send({ m: 'error', text: err })
    this.broadcast(room)
  }

  private rematch(client: Client) {
    const room = client.room
    if (!room?.match || room.match.phase !== 'fin') return
    room.rematch[client.seat] = true
    if (room.rematch[0] && room.rematch[1]) this.start(room)
    this.broadcast(room)
  }

  /** Départ volontaire : abandon si la partie est en cours. */
  leave(client: Client) {
    const room = client.room
    if (!room) return
    client.room = null
    room.players[client.seat] = null
    const other = room.players[client.seat ? 0 : 1]
    if (!other) { this.map.delete(room.code); return }
    if (room.match && room.match.phase !== 'fin') room.match.act(client.seat, { a: 'resign' })
    this.broadcast(room)
  }

  /** Coupure réseau : la place reste réservée. */
  drop(client: Client, now = Date.now()) {
    const room = client.room
    if (!room) return
    client.room = null
    const p = room.players[client.seat]
    if (p?.client === client) { p.client = null; p.goneAt = now }
    this.broadcast(room)
  }

  /** À appeler régulièrement : forfaits et salons abandonnés. */
  sweep(now = Date.now()) {
    for (const room of this.map.values()) {
      const away = room.players.map(p => !p || (!p.client && now - p.goneAt > ABSENCE_MS))
      const nobody = room.players.every(p => !p?.client)
      const last = Math.max(...room.players.map(p => p?.goneAt ?? 0))
      if (nobody && now - last > EMPTY_ROOM_MS) { this.map.delete(room.code); continue }
      if (room.match && room.match.phase !== 'fin' && away[0] !== away[1]) {
        room.match.end(away[0] ? 1 : 0, 'absence')
        this.broadcast(room)
      }
    }
  }

  private broadcast(room: Room) {
    for (const seat of [0, 1] as Seat[]) {
      const client = room.players[seat]?.client
      if (!client) continue
      const state: RoomState = {
        m: 'room', code: room.code, you: seat, round: room.round, options: room.options, rematch: room.rematch,
        players: room.players.map(p => p && { name: p.name, online: !!p.client }),
        view: room.match?.view(seat) ?? null,
      }
      client.send(state)
    }
  }
}
