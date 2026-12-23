import { ref, watch } from 'vue'
import { barSeconds, createRig, playBar, playSting, TRACKS, type TrackId } from './music'
import { load, save } from './storage'

export const musicOn = ref(load('musique', true))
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
    rig = createRig(ctx)
    rig.out.gain.value = VOLUME
    newBus(0.15)
    timer = window.setInterval(tick, 150)
  }
  // iOS laisse parfois le contexte « interrupted » après un appel.
  if (ctx.state !== 'running') void ctx.resume().then(tick).catch(() => {})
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
  if (on) wake()
  else void ctx?.suspend()
})
// Les navigateurs n'autorisent le son qu'après un geste.
for (const type of ['pointerup', 'touchend', 'keydown'] as const) window.addEventListener(type, () => { if (ctx?.state !== 'running') wake() }, { passive: true })
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); else void ctx?.suspend() })
if (import.meta.hot) import.meta.hot.dispose(() => { clearInterval(timer); void ctx?.close() })
