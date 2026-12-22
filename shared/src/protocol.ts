import type { GameOptions } from './engine'
import type { Action, MatchView, Seat } from './match'

export type ClientMsg =
  | { m: 'create'; name: string; options: GameOptions }
  | { m: 'join'; code: string; name: string }
  | { m: 'resume'; code: string; token: string }
  | { m: 'act'; action: Action }
  | { m: 'rematch' }
  | { m: 'leave' }
  | { m: 'ping' }

export interface RoomState {
  m: 'room'
  code: string
  you: Seat
  round: number
  options: GameOptions
  players: ({ name: string; online: boolean } | null)[]
  rematch: [boolean, boolean]
  view: MatchView | null
}
export type ServerMsg =
  | { m: 'joined'; code: string; token: string }
  | RoomState
  | { m: 'closed'; text: string }
  | { m: 'error'; text: string }
  | { m: 'pong' }
