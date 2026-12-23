import {
  CELLS, PORTS, cast, isValidLayout, pieceSet, probe, signature, toGrid,
  type GameOptions, type Layout, type PieceId,
} from './engine'

export type Seat = 0 | 1
export type LogEntry =
  | { t: 'ray'; port: number; exit: number | null; mask: number }
  | { t: 'cell'; cell: number; kind: number }
  /** `layout` n'est transmis qu'à l'auteur de la proposition. */
  | { t: 'guess'; ok: boolean; layout?: Layout }

export type Action =
  | { a: 'place'; layout: Layout }
  | { a: 'unplace' }
  | { a: 'ray'; port: number }
  | { a: 'cell'; cell: number }
  | { a: 'guess'; layout: Layout }
  | { a: 'pass' }
  | { a: 'resign' }

export type EndReason = 'trouve' | 'egalite' | 'erreurs' | 'abandon' | 'absence'
export const ATTEMPTS = 2

export interface SeatView { name: string; ready: boolean; attempts: number; log: LogEntry[]; layout: Layout | null
  /** Nombre de créatures adverses que ce joueur pense avoir situées. */
  located: number }
export interface MatchView {
  solo: boolean
  options: GameOptions
  phase: 'placement' | 'jeu' | 'fin'
  you: Seat
  turn: Seat
  /** Le premier joueur a trouvé : l'autre a une dernière proposition. */
  lastChance: boolean
  winner: Seat | 'egalite' | null
  reason: EndReason | null
  seats: [SeatView, SeatView]
}

interface SeatState { name: string; layout: Layout | null; attempts: number; log: LogEntry[]; located?: number }

const PIECE_IDS = new Set(['corail', 'soufre', 'lagon', 'nacre', 'perle', 'meduse', 'encre'])
/** Nettoie une disposition reçue du réseau. */
export function parseLayout(raw: unknown): Layout | null {
  if (!Array.isArray(raw) || raw.length > 7) return null
  const out: Layout = []
  for (const p of raw) {
    if (!p || typeof p !== 'object' || !PIECE_IDS.has(p.id)) return null
    if (![p.x, p.y, p.rot].every(n => Number.isInteger(n) && n >= 0 && n < 9)) return null
    out.push({ id: p.id as PieceId, x: p.x, y: p.y, rot: p.rot % 4 })
  }
  return out
}

/** Une partie. La même classe sert hors ligne et sur le serveur, qui fait autorité. */
export class Match {
  phase: MatchView['phase'] = 'placement'
  turn: Seat
  lastChance = false
  winner: MatchView['winner'] = null
  reason: EndReason | null = null
  readonly seats: [SeatState, SeatState]

  constructor(readonly options: GameOptions, names: [string, string], readonly first: Seat = 0, readonly solo = false) {
    this.turn = first
    this.seats = names.map(name => ({ name, layout: null, attempts: ATTEMPTS, log: [] })) as unknown as [SeatState, SeatState]
  }

  /** Exploration en solitaire : une seule disposition à trouver. */
  static solo(options: GameOptions, name: string, hidden: Layout): Match {
    const m = new Match(options, [name, 'La fosse'], 0, true)
    m.seats[1].layout = hidden
    m.phase = 'jeu'
    return m
  }

  /** Sauvegarde et reprise d'une partie locale. */
  save(): string {
    const { options, first, solo, phase, turn, lastChance, winner, reason, seats } = this
    return JSON.stringify({ options, first, solo, phase, turn, lastChance, winner, reason, seats })
  }
  static restore(json: string): Match {
    const d = JSON.parse(json)
    const m = new Match(d.options, [d.seats[0].name, d.seats[1].name], d.first, d.solo)
    m.phase = d.phase; m.turn = d.turn; m.lastChance = d.lastChance; m.winner = d.winner; m.reason = d.reason
    m.seats[0] = d.seats[0]; m.seats[1] = d.seats[1]
    return m
  }

  /** Applique une action ; renvoie un message d'erreur ou null. */
  act(seat: Seat, action: Action): string | null {
    const me = this.seats[seat]
    const foe = this.seats[seat ? 0 : 1]
    if (this.phase === 'fin') return 'La partie est terminée.'
    if (action.a === 'resign') { this.end(seat ? 0 : 1, 'abandon'); return null }

    if (this.phase === 'placement') {
      if (action.a === 'unplace') { me.layout = null; return null }
      if (action.a !== 'place') return 'Placez d’abord vos créatures.'
      if (!isValidLayout(action.layout, pieceSet(this.options))) return 'Cette disposition n’est pas valide.'
      me.layout = action.layout.map(p => ({ ...p }))
      if (foe.layout) this.phase = 'jeu'
      return null
    }

    if (this.turn !== seat) return 'Ce n’est pas votre tour.'
    const target = foe.layout!
    if (this.lastChance && action.a !== 'guess' && action.a !== 'pass') return 'Dernière chance : proposez une solution.'
    switch (action.a) {
      case 'ray':
        if (!Number.isInteger(action.port) || action.port < 0 || action.port >= PORTS) return 'Port inconnu.'
        me.log.push({ t: 'ray', port: action.port, ...cast(toGrid(target), action.port) })
        break
      case 'cell':
        if (!this.options.sonde) return 'Le sondage des cases est désactivé.'
        if (!Number.isInteger(action.cell) || action.cell < 0 || action.cell >= CELLS) return 'Case inconnue.'
        me.log.push({ t: 'cell', cell: action.cell, kind: probe(toGrid(target), action.cell) })
        break
      case 'guess': {
        if (!isValidLayout(action.layout, pieceSet(this.options))) return 'Placez toutes les créatures correctement avant de proposer.'
        // Deux dispositions qu'aucune question ne distingue sont toutes deux acceptées.
        const ok = signature(action.layout, !!this.options.sonde) === signature(target, !!this.options.sonde)
        me.log.push({ t: 'guess', ok, layout: action.layout.map(p => ({ ...p })) })
        if (ok) {
          if (this.lastChance) { this.end('egalite', 'egalite'); return null }
          if (this.solo || seat !== this.first) { this.end(seat, 'trouve'); return null }
          this.lastChance = true
          this.turn = seat ? 0 : 1
          return null
        }
        me.attempts--
        if (this.lastChance) { this.end(seat ? 0 : 1, 'trouve'); return null }
        if (me.attempts <= 0) { this.end(seat ? 0 : 1, 'erreurs'); return null }
        break
      }
      case 'pass':
        if (!this.lastChance) return 'On ne peut pas passer.'
        this.end(seat ? 0 : 1, 'trouve')
        return null
      default:
        return 'Action impossible maintenant.'
    }
    if (!this.solo) this.turn = seat ? 0 : 1
    return null
  }

  /** Seul le nombre est partagé, jamais l'emplacement. Vrai s'il a changé. */
  setLocated(seat: Seat, n: number): boolean {
    const max = pieceSet(this.options).length
    if (this.phase !== 'jeu' || !Number.isInteger(n) || n < 0 || n > max || (this.seats[seat].located ?? 0) === n) return false
    this.seats[seat].located = n
    return true
  }

  end(winner: Seat | 'egalite', reason: EndReason) {
    this.phase = 'fin'; this.winner = winner; this.reason = reason
  }

  /** Vue d'un joueur : la disposition adverse n'y figure qu'à la fin. */
  view(you: Seat): MatchView {
    const seat = (i: Seat): SeatView => {
      const s = this.seats[i]
      return {
        name: s.name, ready: !!s.layout, attempts: s.attempts, located: s.located ?? 0,
        log: s.log.map(e => (e.t === 'guess' && i !== you ? { t: 'guess', ok: e.ok } : { ...e })),
        layout: i === you || this.phase === 'fin' ? s.layout?.map(p => ({ ...p })) ?? null : null,
      }
    }
    return {
      solo: this.solo, options: { ...this.options }, phase: this.phase, you, turn: this.turn,
      lastChance: this.lastChance, winner: this.winner, reason: this.reason, seats: [seat(0), seat(1)],
    }
  }
}
