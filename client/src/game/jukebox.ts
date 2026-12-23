import { ref, watch } from 'vue'
import { barSeconds, createRig, playBar, playSting, TRACKS, type TrackId } from './music'
import { load, save } from './storage'

export const musicOn = ref(load('musique', true))
/** Vrai quand le son sort réellement : le navigateur le bloque avant le premier geste. */
export const playing = ref(false)
const VOLUME = 0.75, AHEAD = 0.6

let ctx: AudioContext | null = null
let rig: ReturnType<typeof createRig> | null = null
let playlist: TrackId[] = ['surface']
let index = 0, bar = 0, next = 0, timer = 0
let bus: GainNode | null = null

/** Les morceaux d'une liste s'enchaînent après deux tours complets chacun. */
function tick() {
  if (!ctx || !bus || ctx.state !== 'running') return
  // Après une mise en veille, on repart du présent plutôt que de rattraper.
  if (next < ctx.currentTime) next = ctx.currentTime + 0.08
  while (next < ctx.currentTime + AHEAD) {
    const id = playlist[index % playlist.length]
    if (playlist.length > 1 && bar >= TRACKS[id].chords.length * 2) { index++; bar = 0; continue }
    playBar(ctx, bus, id, bar++, next)
    next += barSeconds(id)
  }
}
function newBus(delay: number) {
  if (!ctx || !rig) return
  const old = bus, now = ctx.currentTime
  if (old) {
    old.gain.cancelScheduledValues(now); old.gain.setTargetAtTime(0, now, 0.4)
    window.setTimeout(() => old.disconnect(), 4000)
  }
  bus = ctx.createGain()
  bus.connect(rig.input)
  bar = 0; next = now + delay
}
function wake() {
  if (!musicOn.value || document.visibilityState !== 'visible') return
  if (!ctx) {
    try { ctx = new AudioContext({ latencyHint: 'playback' }) } catch { return }
    const c = ctx
    c.onstatechange = () => { playing.value = c.state === 'running'; tick() }
    rig = createRig(ctx)
    rig.out.gain.value = VOLUME
    newBus(0.15)
    timer = window.setInterval(tick, 150)
  }
  // iOS laisse parfois le contexte « interrupted » après un appel.
  if (ctx.state !== 'running') void ctx.resume().then(tick).catch(() => {})
  playing.value = ctx.state === 'running'
}

/** Certains téléphones annoncent un son actif alors que l'horloge audio est figée : on relance. */
let checking = false
function unstick(tries = 3) {
  if (checking || !ctx || !tries) return
  checking = true
  const c = ctx, before = c.currentTime
  window.setTimeout(() => {
    checking = false
    if (!musicOn.value || document.visibilityState !== 'visible' || c.currentTime > before) return
    void c.suspend().catch(() => {}).then(() => c.resume()).then(tick).catch(() => {})
    unstick(tries - 1)
  }, 700)
}

/** Le bouton lance la musique si elle ne joue pas encore, sinon il la coupe ou la remet. */
let heard = false
export function toggleMusic() {
  if (musicOn.value && !heard) { wake(); unstick() }
  else musicOn.value = !musicOn.value
  heard = musicOn.value
}

export function setPlaylist(list: TrackId[], delay = 0.9) {
  if (list.join() === playlist.join()) return
  playlist = list; index = 0
  newBus(delay)
}
export function sting(win: boolean) {
  if (!ctx || !rig || !musicOn.value || ctx.state !== 'running') return
  playSting(ctx, rig.input, win, ctx.currentTime + 0.15)
}

watch(musicOn, on => {
  save('musique', on)
  if (on) { wake(); unstick() }
  else void ctx?.suspend()
})
// Les navigateurs n'autorisent le son qu'après un geste. On note d'abord si la musique
// s'entendait avant ce geste, pour que le bouton sache s'il doit lancer ou couper.
for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, () => { heard = playing.value }, { capture: true, passive: true })
let started = false
for (const type of ['pointerup', 'touchend', 'click', 'keydown'] as const) window.addEventListener(type, e => {
  if ((e as KeyboardEvent).key === 'Tab' || (started && ctx?.state === 'running')) return
  wake()
  if (type === 'click' || type === 'keydown') { started = true; unstick() }
}, { capture: true, passive: true })
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); else void ctx?.suspend() })
if (import.meta.hot) import.meta.hot.dispose(() => { clearInterval(timer); void ctx?.close() })
