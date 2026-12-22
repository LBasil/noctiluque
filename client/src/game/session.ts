import { computed, reactive, ref, shallowRef } from 'vue'
import { hashSeed, pieceSet, randomLayout, seeded, type GameOptions } from '../../../shared/src/engine'
import { Match, type Action, type MatchView } from '../../../shared/src/match'
import type { Level } from '../../../shared/src/ai'
import type { ClientMsg, RoomState, ServerMsg } from '../../../shared/src/protocol'
import AiWorker from './ai.worker?worker&inline'
import { load, save } from './storage'

export type Mode = 'solo' | 'jour' | 'ia' | 'ligne'
export const LEVEL_NAME: Record<Level, string> = { facile: 'Bernard-l’ermite', normal: 'Pieuvre', expert: 'Baudroie' }

export const settings = reactive(load('reglages', {
  name: '', level: 'normal' as Level, meduse: false, encre: false, assist: true,
}))
export const saveSettings = () => save('reglages', { ...settings })
const options = (): GameOptions => ({ meduse: settings.meduse, encre: settings.encre, assist: settings.assist })
const playerName = () => settings.name.trim().slice(0, 16) || 'Vous'

export const mode = ref<Mode | null>(null)
export const view = shallowRef<MatchView | null>(null)
/** Change à chaque nouvelle partie : sert de clé au carnet de notes. */
export const matchId = ref('')
export const thinking = ref(false)
export const toast = ref('')
export const best = ref<Record<string, number>>(load('records', {}))
export const myTurn = computed(() => view.value?.phase === 'jeu' && view.value.turn === view.value.you)

let toastTimer = 0
export function say(text: string) {
  toast.value = text
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (toast.value = ''), 3600)
}

// ------------------------------------------------------------------ hors ligne
let match: Match | null = null
let level: Level = 'normal'
let worker: Worker | null = null
let job = 0

interface LocalSave { id: string; mode: Mode; level: Level; match: string }
export const canResume = ref(!!load<LocalSave | null>('partie', null))

function publish() {
  if (!match) return
  view.value = match.view(0)
  if (match.phase === 'fin') {
    save('partie', null); canResume.value = false
    if (match.solo && match.winner === 0) record()
  } else {
    save('partie', { id: matchId.value, mode: mode.value, level, match: match.save() }); canResume.value = true
  }
}
export const recordKey = (o: GameOptions) => (o.meduse ? 'm' : '') + (o.encre ? 'e' : '') || 'base'
export const questionCount = (v: MatchView) => v.seats[v.you].log.filter(e => e.t !== 'guess').length
function record() {
  const v = view.value!, k = recordKey(v.options), n = questionCount(v)
  if (!best.value[k] || n < best.value[k]) { best.value = { ...best.value, [k]: n }; save('records', best.value) }
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

export function startSolo(daily: boolean) {
  const o = options()
  const d = new Date()
  const day = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
  const rng = daily ? seeded(hashSeed(day + recordKey(o))) : Math.random
  match = Match.solo(o, playerName(), randomLayout(pieceSet(o), rng))
  mode.value = daily ? 'jour' : 'solo'
  matchId.value = newId()
  publish()
}

let aiStarts = Math.random() < 0.5
export function startAi() {
  const o = options()
  level = settings.level
  match = new Match(o, [playerName(), LEVEL_NAME[level]], aiStarts ? 1 : 0)
  aiStarts = !aiStarts
  match.act(1, { a: 'place', layout: randomLayout(pieceSet(o)) })
  mode.value = 'ia'
  matchId.value = newId()
  publish()
}

export function resumeLocal() {
  const s = load<LocalSave | null>('partie', null)
  if (!s) return
  try {
    match = Match.restore(s.match)
    mode.value = s.mode; level = s.level; matchId.value = s.id
    publish()
    aiTurn()
  } catch { save('partie', null); canResume.value = false; say('Cette partie n’a pas pu être reprise.') }
}

function aiTurn() {
  if (!match || match.solo || match.phase !== 'jeu' || match.turn !== 1) return
  const current = match, id = ++job, started = Date.now()
  thinking.value = true
  worker ??= new AiWorker()
  worker.onmessage = (e: MessageEvent<{ id: number; action: Action }>) => {
    if (e.data.id !== job || match !== current) return
    const wait = Math.max(0, 1100 - (Date.now() - started))
    window.setTimeout(() => {
      if (id !== job || match !== current) return
      thinking.value = false
      current.act(1, e.data.action)
      publish()
      aiTurn()
    }, wait)
  }
  // L'IA ne reçoit que son propre journal, jamais votre disposition.
  worker.postMessage({ id, input: { log: match.view(1).seats[1].log, options: { ...match.options }, level, lastChance: match.lastChance } })
}

// ------------------------------------------------------------------ en ligne
export const room = shallowRef<RoomState | null>(null)
export const net = ref<'off' | 'connexion' | 'ok' | 'coupe'>('off')
export const netError = ref('')
export const onlineAvailable = !__SINGLE__

function serverUrl(): string {
  const raw = import.meta.env.VITE_SERVER_URL || (import.meta.env.DEV ? `http://${location.hostname}:3001` : location.origin)
  return raw.replace(/^http/, 'ws').replace(/\/$/, '')
}
interface Ticket { code: string; token: string }
let ws: WebSocket | null = null
let ticket: Ticket | null = load<Ticket | null>('salon', null)
let retry = 0, retryTimer = 0, pinger = 0
let wanted = false
let pending: ClientMsg | null = null
export const canRejoin = ref(!!ticket)

const send = (m: ClientMsg) => { if (ws?.readyState === WebSocket.OPEN) { ws.send(JSON.stringify(m)); return true } return false }

function connect() {
  clearTimeout(retryTimer)
  if (ws && ws.readyState <= WebSocket.OPEN) return
  net.value = room.value || retry ? 'coupe' : 'connexion'
  let socket: WebSocket
  try { socket = new WebSocket(serverUrl()) } catch { net.value = 'off'; netError.value = 'Adresse du serveur invalide.'; return }
  ws = socket
  socket.onopen = () => {
    if (ws !== socket) return
    retry = 0; net.value = 'ok'; netError.value = ''
    if (pending) { send(pending); pending = null }
    else if (ticket) send({ m: 'resume', ...ticket })
    clearInterval(pinger)
    pinger = window.setInterval(() => send({ m: 'ping' }), 25_000)
  }
  socket.onmessage = e => { if (ws === socket) receive(JSON.parse(e.data)) }
  socket.onclose = () => {
    if (ws !== socket) return
    ws = null
    clearInterval(pinger)
    if (!wanted) { net.value = 'off'; return }
    net.value = room.value ? 'coupe' : 'connexion'
    // Un hébergement gratuit peut mettre une minute à se réveiller.
    if (++retry > 25) { wanted = false; net.value = 'off'; netError.value = 'Le serveur ne répond pas. Réessayez dans un instant.'; return }
    retryTimer = window.setTimeout(connect, Math.min(5000, 600 * retry))
  }
}

function receive(msg: ServerMsg) {
  if (msg.m === 'joined') {
    ticket = { code: msg.code, token: msg.token }
    save('salon', ticket); canRejoin.value = true
  } else if (msg.m === 'room') {
    room.value = msg
    mode.value = 'ligne'
    if (msg.view) { matchId.value = msg.code + msg.round; view.value = msg.view }
  } else if (msg.m === 'error') say(msg.text)
  else if (msg.m === 'closed') { netError.value = msg.text; endOnline(); say(msg.text) }
}

function open(msg: ClientMsg | null) {
  netError.value = ''; wanted = true; retry = 0
  if (msg && send(msg)) return
  pending = msg
  connect()
}
export function createRoom() { forget(); open({ m: 'create', name: playerName() === 'Vous' ? '' : playerName(), options: options() }) }
export function joinRoom(code: string) { forget(); open({ m: 'join', code, name: playerName() === 'Vous' ? '' : playerName() }) }
export function rejoin() { open(ticket ? { m: 'resume', ...ticket } : null) }

function forget() { ticket = null; save('salon', null); canRejoin.value = false }
function endOnline() {
  wanted = false; pending = null; forget()
  room.value = null; view.value = null; mode.value = null; net.value = 'off'
  clearTimeout(retryTimer); clearInterval(pinger)
  const s = ws; ws = null; s?.close()
}
export const cancelOnline = () => { send({ m: 'leave' }); netError.value = ''; endOnline() }

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && wanted && !ws) { retry = 0; connect() }
})

// ------------------------------------------------------------------ commun
export function act(action: Action): boolean {
  if (mode.value === 'ligne') {
    if (send({ m: 'act', action })) return true
    say('Connexion interrompue, reprise en cours…')
    return false
  }
  if (!match) return false
  const err = match.act(0, action)
  if (err) { say(err); return false }
  publish()
  aiTurn()
  return true
}

export function rematch() {
  if (mode.value === 'ligne') send({ m: 'rematch' })
  else if (mode.value === 'ia') startAi()
  else startSolo(false)
}

/** Retour au menu. Une partie locale reste reprenable, une partie en ligne est quittée. */
export function quit() {
  job++; thinking.value = false
  if (mode.value === 'ligne') return cancelOnline()
  match = null; view.value = null; mode.value = null
}
