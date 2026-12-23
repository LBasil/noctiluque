import { computed, reactive, ref, shallowRef } from 'vue'
import { hashSeed, pieceSet, randomLayout, seeded, type GameOptions } from '../../../shared/src/engine'
import { Match, type Action, type MatchView } from '../../../shared/src/match'
import type { Level } from '../../../shared/src/ai'
import type { ClientMsg, Reply, RoomState, Ticket } from '../../../shared/src/protocol'
import AiWorker from './ai.worker?worker&inline'
import { load, save } from './storage'

export type Mode = 'solo' | 'jour' | 'ia' | 'ligne'
export const LEVEL_NAME: Record<Level, string> = { facile: 'Bernard-l’ermite', normal: 'Pieuvre', expert: 'Baudroie' }

export const settings = reactive({
  name: '', level: 'normal' as Level, meduse: false, encre: false, assist: true, sonde: false, ...load('reglages', {}),
})
export const saveSettings = () => save('reglages', { ...settings })
const options = (): GameOptions => ({ meduse: settings.meduse, encre: settings.encre, assist: settings.assist, sonde: settings.sonde })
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
  worker.onmessage = (e: MessageEvent<{ id: number; action: Action; located: number }>) => {
    if (e.data.id !== job || match !== current) return
    const wait = Math.max(0, 1100 - (Date.now() - started))
    window.setTimeout(() => {
      if (id !== job || match !== current) return
      thinking.value = false
      current.setLocated(1, e.data.located)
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

let ticket: Ticket | null = load<Ticket | null>('salon', null)
export const canRejoin = ref(!!ticket)
/** Change à chaque entrée ou sortie : les réponses d'un ancien salon sont ignorées. */
let visit = 0
let timer = 0, fails = 0

async function post(msg: ClientMsg): Promise<Reply> {
  const r = await fetch('/api/salon', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(msg), signal: AbortSignal.timeout(12_000),
  })
  return await r.json() as Reply
}

/** Rythme des relectures : rapide quand on attend l'autre, plus lent quand c'est à nous. */
function delay() {
  if (fails) return Math.min(10_000, 1000 * 2 ** fails)
  return myTurn.value ? 8000 : 2000
}
function schedule() {
  clearTimeout(timer)
  if (ticket && room.value && document.visibilityState === 'visible') timer = window.setTimeout(sync, delay())
}

function receive(r: Reply) {
  if (r.closed) { endOnline(); netError.value = r.closed; say(r.closed); return }
  if (r.error) say(r.error)
  const s = r.state
  if (!s || (room.value?.code === s.code && s.rev < room.value.rev)) return
  room.value = s
  mode.value = 'ligne'
  if (s.view) { matchId.value = s.code + s.round; view.value = s.view }
}

/** Nombre de créatures posées dans l'hypothèse du joueur, transmis à la relecture suivante. */
export const located = ref(0)

async function sync() {
  if (!ticket) return
  const v = visit
  try {
    const r = await post({ m: 'sync', ...ticket, since: room.value?.stamp, located: located.value })
    if (v !== visit) return
    fails = 0; net.value = 'ok'
    receive(r)
  } catch {
    if (v !== visit) return
    if (++fails >= 2) net.value = 'coupe'
  }
  if (v === visit) schedule()
}

async function enter(msg: ClientMsg) {
  const v = ++visit
  netError.value = ''; net.value = 'connexion'; fails = 0
  try {
    const r = await post(msg)
    if (v !== visit) return
    if (!r.state) {
      net.value = 'off'; netError.value = r.closed ?? r.error ?? 'Réponse inattendue du serveur.'
      if (r.closed) forget()
      if (msg.m === 'sync') say(netError.value)
      return
    }
    if (r.token) { ticket = { code: r.state.code, token: r.token }; save('salon', ticket); canRejoin.value = true }
    net.value = 'ok'
    receive(r); schedule()
  } catch {
    if (v !== visit) return
    net.value = 'off'; netError.value = 'Le serveur ne répond pas. Vérifiez votre connexion et réessayez.'
    if (msg.m === 'sync') say(netError.value)
  }
}
const onlineName = () => (playerName() === 'Vous' ? '' : playerName())
export function createRoom() { forget(); void enter({ m: 'create', name: onlineName(), options: options() }) }
export function joinRoom(code: string) { forget(); void enter({ m: 'join', code, name: onlineName() }) }
export function rejoin() { if (ticket) void enter({ m: 'sync', ...ticket }) }

let sending = false
async function sendOnline(msg: ClientMsg) {
  if (sending) return
  sending = true
  const v = visit
  clearTimeout(timer)
  try {
    const r = await post(msg)
    if (v === visit) { fails = 0; net.value = 'ok'; receive(r) }
  } catch { if (v === visit) say('Envoi impossible. Vérifiez votre connexion et réessayez.') }
  sending = false
  if (v === visit) schedule()
}

function forget() { ticket = null; save('salon', null); canRejoin.value = false }
function endOnline() {
  visit++; clearTimeout(timer); forget()
  room.value = null; view.value = null; mode.value = null; net.value = 'off'
}
export function cancelOnline() {
  if (ticket) void post({ m: 'leave', ...ticket }).catch(() => {})
  netError.value = ''; endOnline()
}
document.addEventListener('visibilitychange', () => {
  clearTimeout(timer)
  if (document.visibilityState === 'visible' && ticket && room.value) { fails = 0; void sync() }
})

// ------------------------------------------------------------------ commun
export function act(action: Action): boolean {
  if (mode.value === 'ligne') {
    if (!ticket || sending) return false
    void sendOnline({ m: 'act', action, ...ticket })
    return true
  }
  if (!match) return false
  const err = match.act(0, action)
  if (err) { say(err); return false }
  publish()
  aiTurn()
  return true
}

export function rematch() {
  if (mode.value === 'ligne') { if (ticket) void sendOnline({ m: 'rematch', ...ticket }) }
  else if (mode.value === 'ia') startAi()
  else startSolo(false)
}

/** Retour au menu. Une partie locale reste reprenable, une partie en ligne est quittée. */
export function quit() {
  job++; thinking.value = false
  if (mode.value === 'ligne') return cancelOnline()
  match = null; view.value = null; mode.value = null
}
