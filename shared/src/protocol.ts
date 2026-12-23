import type { GameOptions } from './engine'
import type { Action, MatchView, Seat } from './match'

/** Tout passe par POST /api/salon : une requête, une réponse. */
export type ClientMsg =
  | { m: 'create'; name: string; options: GameOptions }
  | { m: 'join'; code: string; name: string }
  | ({ m: 'sync'; since?: string; located?: number } & Ticket)
  | ({ m: 'act'; action: Action } & Ticket)
  | ({ m: 'rematch' } & Ticket)
  | ({ m: 'leave' } & Ticket)

export interface Ticket { code: string; token: string }

export interface RoomState {
  code: string
  you: Seat
  /** Numéro croissant : permet d'ignorer une réponse arrivée en retard. */
  rev: number
  /** Empreinte à renvoyer dans `since` pour ne recevoir que les nouveautés. */
  stamp: string
  round: number
  options: GameOptions
  players: ({ name: string; online: boolean } | null)[]
  rematch: [boolean, boolean]
  view: MatchView | null
}
export interface Reply {
  state?: RoomState
  /** Présent à l'entrée dans un salon. */
  token?: string
  /** Rien de nouveau depuis `since`. */
  same?: true
  /** Action refusée, la partie continue. */
  error?: string
  /** Le salon n'est plus accessible. */
  closed?: string
}
