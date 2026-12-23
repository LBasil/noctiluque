/**
 * Musiques originales de Noctiluque, jouées par synthèse (Web Audio) : aucun fichier à charger.
 * Une mesure est programmée à la fois, avec de petites variations pour ne pas lasser.
 */
export type TrackId = 'surface' | 'abysse' | 'courant'
type Ctx = BaseAudioContext
/** [temps dans la mesure, note, durée en temps] */
type Note = [number, string, number]
interface Track {
  bpm: number; beats: number
  /** Accord de chaque mesure : basse puis nappe. */
  chords: string[]
  melody: Note[][]
  /** Indices dans l'accord, répartis sur la mesure. */
  arp: number[]
  arpGain: number; padGain: number; bubbles: number
}

const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
export function freq(name: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name)!
  const midi = STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12
  return 440 * 2 ** ((midi - 69) / 12)
}

export const TRACKS: Record<TrackId, Track> = {
  // Valse flottante en ré majeur : la barque, le soleil sur l'eau.
  surface: {
    bpm: 88, beats: 3,
    chords: ['D2 F#3 A3 C#4', 'B1 F#3 A3 D4', 'G2 G3 B3 F#4', 'A2 G3 B3 E4', 'D2 F#3 A3 C#4', 'F#2 E3 A3 C#4', 'G2 G3 B3 D4', 'A2 E3 A3 C#4',
      'B1 F#3 A3 D4', 'E2 G3 B3 D4', 'A2 G3 C#4 E4', 'D2 F#3 A3 E4', 'G2 G3 B3 D4', 'G2 G3 A#3 D4', 'D2 F#3 A3 D4', 'A2 G3 B3 E4'],
    melody: [[[0, 'A4', 2], [2, 'F#5', 1]], [[0, 'E5', 1.5], [1.5, 'D5', 1.5]], [[0, 'B4', 2], [2, 'D5', 1]], [[0, 'E5', 3]],
      [[0, 'F#5', 1], [1, 'A5', 2]], [[0, 'G#5', 1], [1, 'E5', 2]], [[0, 'D5', 1], [1, 'B4', 1], [2, 'D5', 1]], [[0, 'C#5', 3]],
      [[0, 'D5', 2], [2, 'F#5', 1]], [[0, 'G5', 1.5], [1.5, 'F#5', 1.5]], [[0, 'E5', 2], [2, 'C#5', 1]], [[0, 'A4', 3]],
      [[0, 'B4', 1], [1, 'D5', 1], [2, 'G5', 1]], [[0, 'F5', 1.5], [1.5, 'D5', 1.5]], [[0, 'A4', 3]], []],
    arp: [1, 2, 3, 2, 3, 2], arpGain: 0.1, padGain: 0.05, bubbles: 0.35,
  },
  // Très lent, en la mineur : la lumière ne descend plus jusqu'ici.
  abysse: {
    bpm: 58, beats: 4,
    chords: ['A1 E3 G3 C4', 'A1 E3 A3 B3', 'F2 E3 A3 C4', 'F2 E3 G3 C4', 'D2 F3 A3 E4', 'D2 F3 A3 C4', 'E2 D3 G3 B3', 'E2 E3 A3 B3',
      'C2 E3 G3 B3', 'G2 D3 G3 B3', 'F2 E3 A3 C4', 'A1 E3 G3 B3', 'D2 F3 A3 C4', 'F2 F3 A3 D4', 'E2 E3 A3 B3', 'E2 E3 G#3 B3'],
    melody: [[[0, 'E5', 3]], [[1.5, 'D5', .5], [2, 'B4', 2]], [[0, 'C5', 3]], [], [[0, 'A4', 1], [1, 'C5', 1], [2, 'E5', 2]], [[2, 'D5', 2]], [[0, 'B4', 3]], [],
      [[0, 'G5', 2], [2, 'E5', 2]], [[0, 'D5', 3]], [[1, 'C5', 1], [2, 'A4', 2]], [], [[0, 'F5', 1.5], [1.5, 'E5', 2.5]], [[0, 'D5', 1], [1, 'A4', 3]], [[0, 'B4', 2]], [[2, 'G#4', 2]]],
    arp: [1, 3, 2, 3], arpGain: 0.055, padGain: 0.075, bubbles: 0.55,
  },
  // Un courant régulier en mi mineur : on réfléchit, l'adversaire aussi.
  courant: {
    bpm: 96, beats: 4,
    chords: ['E2 G3 B3 D4', 'E2 G3 B3 F#4', 'C2 G3 B3 E4', 'C2 G3 C4 E4', 'A1 E3 A3 C4', 'A1 G3 C4 E4', 'D2 F#3 A3 E4', 'B1 F#3 A3 D4',
      'G2 G3 B3 D4', 'D2 F#3 A3 D4', 'C2 E3 G3 B3', 'A1 E3 G3 C4', 'F#2 E3 A3 C4', 'B1 F#3 A3 E4', 'E2 G3 B3 D4', 'E2 G3 B3 E4'],
    melody: [[[0, 'B4', 1.5], [1.5, 'E5', 2.5]], [[1, 'D5', 1], [2, 'B4', 2]], [[0, 'G4', 1.5], [1.5, 'B4', 2.5]], [], [[0, 'C5', 1.5], [1.5, 'E5', 1.5], [3, 'D5', 1]], [[0, 'C5', 3]], [[0, 'A4', 1.5], [1.5, 'F#4', 2.5]], [],
      [[0, 'D5', 1.5], [1.5, 'G5', 2.5]], [[0, 'F#5', 2], [2, 'D5', 2]], [[0, 'E5', 3]], [[2, 'C5', 1], [3, 'B4', 1]], [[0, 'A4', 2], [2, 'C5', 2]], [[0, 'B4', 3]], [[0, 'E5', 4]], []],
    arp: [1, 2, 3, 2, 1, 3, 2, 3], arpGain: 0.1, padGain: 0.045, bubbles: 0.25,
  },
}
export const barSeconds = (id: TrackId) => (60 / TRACKS[id].bpm) * TRACKS[id].beats

/** Sortie commune : écho, réverbération sous-marine et limiteur. */
export function createRig(ctx: Ctx) {
  const input = ctx.createGain(), out = ctx.createGain()
  const wet = ctx.createGain(), echo = ctx.createDelay(1), back = ctx.createGain(), damp = ctx.createBiquadFilter()
  const room = ctx.createConvolver(), limit = ctx.createDynamicsCompressor()
  const len = Math.floor(ctx.sampleRate * 2.8), ir = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c)
    let low = 0
    // Une queue qui s'assombrit avec le temps, comme sous l'eau.
    for (let i = 0; i < len; i++) { const t = i / len; low += (Math.random() * 2 - 1 - low) * (0.5 * (1 - t) + 0.04); d[i] = low * (1 - t) ** 2.6 }
  }
  room.buffer = ir
  wet.gain.value = 0.5; echo.delayTime.value = 0.42; back.gain.value = 0.32
  damp.type = 'lowpass'; damp.frequency.value = 1800
  limit.threshold.value = -12; limit.ratio.value = 6
  input.connect(out); input.connect(wet); wet.connect(room); room.connect(out)
  input.connect(echo); echo.connect(damp); damp.connect(back); back.connect(echo); damp.connect(wet)
  out.connect(limit); limit.connect(ctx.destination)
  return { input, out }
}

function voice(ctx: Ctx, to: AudioNode, t: number, peak: number, attack: number, hold: number, release: number, pan = 0) {
  const g = ctx.createGain(), p = ctx.createStereoPanner()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(peak, t + attack)
  g.gain.setValueAtTime(peak, t + attack + hold)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release)
  p.pan.value = pan
  g.connect(p); p.connect(to)
  return { g, end: t + attack + hold + release + 0.05 }
}
function osc(ctx: Ctx, to: AudioNode, type: OscillatorType, f: number, t: number, end: number, detune = 0) {
  const o = ctx.createOscillator()
  o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune
  o.connect(to); o.start(t); o.stop(end)
  return o
}
/** Goutte : lame de marimba mouillée. */
function drop(ctx: Ctx, to: AudioNode, t: number, f: number, gain: number, len: number, pan = 0) {
  const a = voice(ctx, to, t, gain, 0.006, 0, len, pan)
  osc(ctx, a.g, 'sine', f, t, a.end)
  const b = voice(ctx, to, t, gain * 0.22, 0.004, 0, len * 0.22, pan)
  osc(ctx, b.g, 'sine', f * 4, t, b.end)
}
/** Chant : sinus doux avec un léger vibrato, pour la mélodie. */
function sing(ctx: Ctx, to: AudioNode, t: number, f: number, gain: number, len: number) {
  const a = voice(ctx, to, t, gain, 0.07, len * 0.6, len * 0.8 + 0.5)
  const o = osc(ctx, a.g, 'sine', f, t, a.end), o2 = osc(ctx, a.g, 'triangle', f, t, a.end, 5)
  const lfo = ctx.createOscillator(), depth = ctx.createGain()
  lfo.frequency.value = 4.6; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(f * 0.006, t + 0.6)
  lfo.connect(depth); depth.connect(o.frequency); depth.connect(o2.frequency); lfo.start(t); lfo.stop(a.end)
  drop(ctx, to, t, f, gain * 0.7, 1.2)
}
function pad(ctx: Ctx, to: AudioNode, t: number, f: number, gain: number, len: number, pan: number) {
  const a = voice(ctx, to, t, gain, len * 0.35, len * 0.5, len * 0.55, pan)
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'; lp.Q.value = 1.5
  lp.frequency.setValueAtTime(420, t); lp.frequency.linearRampToValueAtTime(1100, t + len * 0.6); lp.frequency.linearRampToValueAtTime(420, a.end)
  lp.connect(a.g)
  osc(ctx, lp, 'triangle', f, t, a.end, -6); osc(ctx, lp, 'sawtooth', f, t, a.end, 6)
}
function bubble(ctx: Ctx, to: AudioNode, t: number, rnd: () => number) {
  const n = 1 + Math.floor(rnd() * 3), pan = rnd() * 1.4 - 0.7
  for (let i = 0; i < n; i++) {
    const at = t + i * (0.07 + rnd() * 0.06), f = 380 + rnd() * 500
    const a = voice(ctx, to, at, 0.022, 0.012, 0, 0.1, pan)
    osc(ctx, a.g, 'sine', f, at, a.end).frequency.exponentialRampToValueAtTime(f * 1.9, at + 0.1)
  }
}
let noise: AudioBuffer | null = null
/** Une vague par mesure : souffle filtré qui monte puis se retire. */
function wave(ctx: Ctx, to: AudioNode, t: number, len: number, pan: number) {
  if (!noise || noise.sampleRate !== ctx.sampleRate) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
    const d = noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), a = voice(ctx, to, t, 0.03, len * 0.5, 0, len * 0.9, pan)
  s.buffer = noise; s.loop = true
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(250, t); lp.frequency.linearRampToValueAtTime(700, t + len * 0.5); lp.frequency.linearRampToValueAtTime(220, a.end)
  s.connect(lp); lp.connect(a.g); s.start(t); s.stop(a.end)
}

/** Programme la mesure numéro `bar` (croissant) d'un morceau à l'instant `t`. */
export function playBar(ctx: Ctx, to: AudioNode, id: TrackId, bar: number, t: number, rnd: () => number = Math.random) {
  const k = TRACKS[id], beat = 60 / k.bpm, len = beat * k.beats
  const i = bar % k.chords.length, pass = Math.floor(bar / k.chords.length)
  const [bass, ...chord] = k.chords[i].split(' ').map(freq)
  chord.forEach((f, j) => pad(ctx, to, t, f, k.padGain, len, (j - 1) * 0.5))
  // La basse est doublée à l'octave : les petits haut-parleurs ne rendent pas le grave.
  const b = voice(ctx, to, t, 0.17, 0.05, len * 0.45, len * 0.5)
  osc(ctx, b.g, 'sine', bass, t, b.end)
  const b2 = voice(ctx, to, t, 0.06, 0.05, len * 0.3, len * 0.5)
  osc(ctx, b2.g, 'triangle', bass * 2, t, b2.end)
  k.arp.forEach((n, j) => {
    if (bar && rnd() < 0.12) return
    const soft = j ? 0.7 + rnd() * 0.3 : 1
    drop(ctx, to, t + (j * len) / k.arp.length, chord[n - 1] * 2, k.arpGain * soft, 0.9, j % 2 ? 0.35 : -0.35)
  })
  // Un tour sur trois, la mélodie se tait et laisse respirer.
  if (pass % 3 !== 2) for (const [at, note, d] of k.melody[i]) sing(ctx, to, t + at * beat, freq(note), 0.085, d * beat)
  if (bar % 2 === 0) wave(ctx, to, t, len, rnd() - 0.5)
  if (rnd() < k.bubbles) bubble(ctx, to, t + rnd() * len * 0.8, rnd)
}

/** Court motif de fin de partie. */
export function playSting(ctx: Ctx, to: AudioNode, win: boolean, t: number) {
  const up = ['D4', 'F#4', 'A4', 'D5', 'F#5', 'A5'], down = ['E5', 'C5', 'A4', 'F4', 'E4']
  ;(win ? up : down).forEach((n, i) => drop(ctx, to, t + i * (win ? 0.13 : 0.3), freq(n), 0.16, 1.6, i % 2 ? 0.3 : -0.3))
  ;(win ? ['D3', 'A3', 'E4', 'F#4'] : ['A2', 'E3', 'A3', 'C4']).forEach(n => pad(ctx, to, t + (win ? 0.65 : 1.2), freq(n), 0.07, 2.2, 0))
}
