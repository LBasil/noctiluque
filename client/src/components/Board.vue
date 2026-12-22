<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  CELLS, KIND_LABEL, PIECES, PORTS, SIZE, TINTS, cellLabel, inBounds, layoutIssues, portLabel, shapeOf,
  type Layout, type PieceId, type Placement, type RayPath,
} from '../../../shared/src/engine'
import type { LogEntry } from '../../../shared/src/match'
import Creature from './Creature.vue'

const props = defineProps<{
  layout: Layout
  log?: LogEntry[]
  set?: PieceId[]
  /** Pièces déplaçables, réserve affichée sous la grille. */
  editable?: boolean
  /** Mode sonde : un appui vise une case, les pièces sont translucides. */
  probing?: boolean
  /** Mode croix : on coche les cases où l'on pense qu'il n'y a rien. */
  crossing?: boolean
  marks?: number[]
  /** Cases vides à coup sûr, déduites des réponses. */
  sureEmpty?: number[]
  portsActive?: boolean
  /** Attire l'œil sur les ports encore jouables. */
  portsInvite?: boolean
  selPort?: number | null
  selCell?: number | null
  path?: RayPath | null
  /** Ports et cases dont la réponse contredit l'hypothèse. */
  wrongPorts?: number[]
  wrongCells?: number[]
  label: string
}>()
const emit = defineEmits<{ 'update:layout': [Layout]; port: [number]; cell: [number]; 'update:marks': [number[]] }>()

const svg = ref<SVGSVGElement>()
const UNITS = SIZE + 2

const ports = computed(() => {
  const info = new Map<number, { hex: string; text: string }>()
  for (const e of props.log ?? []) {
    if (e.t !== 'ray') continue
    const hex = e.exit === null ? '#10141f' : TINTS[e.mask].hex
    if (e.exit === null) info.set(e.port, { hex, text: '✕' })
    else if (e.exit === e.port) info.set(e.port, { hex, text: '↩' })
    else { info.set(e.port, { hex, text: portLabel(e.exit) }); info.set(e.exit, { hex, text: portLabel(e.port) }) }
  }
  return Array.from({ length: PORTS }, (_, p) => {
    const i = p % SIZE, side = (p / SIZE) | 0
    const hit = info.get(p)
    return {
      p, x: side === 1 ? SIZE : side === 3 ? -1 : i, y: side === 0 ? -1 : side === 2 ? SIZE : i,
      name: portLabel(p), hit, ink: hit ? (light(hit.hex) ? '#0a262c' : '#fff') : '#fff3d9',
    }
  })
})
function light(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 135
}
const probes = computed(() => (props.log ?? []).flatMap(e => (e.t === 'cell' ? [e] : [])))
const cells = Array.from({ length: CELLS }, (_, c) => c)
const bad = computed(() => new Set(props.editable ? layoutIssues(props.layout).map(i => i.id) : []))
const spare = computed(() => (props.set ?? []).filter(id => !props.layout.some(p => p.id === id)))

const segments = computed(() => {
  const pts = props.path?.points ?? []
  let at = 0
  return pts.slice(1).map((b, i) => {
    const a = pts[i], len = Math.hypot(b.x - a.x, b.y - a.y), start = at
    at += len
    return { a, b, len, delay: start * 0.07, dur: len * 0.07, hex: TINTS[a.mask].hex }
  })
})

// ---- glisser-déposer
interface Drag { id: PieceId; rot: number; from: Placement | null; sx: number; sy: number; dx: number; dy: number; x: number; y: number; moved: boolean; pointer: number; lift: number }
const drag = ref<Drag | null>(null)
const target = computed<Placement | null>(() => {
  const d = drag.value
  if (!d?.moved) return null
  const s = shapeOf(d.id, d.rot)
  if (d.x < -1.2 || d.y < -1.2 || d.x + s.w > SIZE + 1.2 || d.y + s.h > SIZE + 1.2) return null
  return { id: d.id, rot: d.rot, x: Math.max(0, Math.min(SIZE - s.w, Math.round(d.x))), y: Math.max(0, Math.min(SIZE - s.h, Math.round(d.y))) }
})

function toUnits(e: PointerEvent) {
  const r = svg.value!.getBoundingClientRect()
  return { x: ((e.clientX - r.left) / r.width) * UNITS - 1, y: ((e.clientY - r.top) / r.height) * UNITS - 1 }
}
function grab(e: PointerEvent, id: PieceId, from: Placement | null) {
  if (!props.editable || props.probing || props.crossing || e.button > 0) return
  e.preventDefault()
  const u = toUnits(e), rot = from?.rot ?? 0, s = shapeOf(id, rot)
  drag.value = {
    id, rot, from, sx: e.clientX, sy: e.clientY, dx: from ? u.x - from.x : s.w / 2, dy: from ? u.y - from.y : s.h / 2,
    x: from?.x ?? 0, y: from?.y ?? 0, moved: false, pointer: e.pointerId, lift: e.pointerType === 'touch' && !from ? 1.3 : 0,
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', drop)
  window.addEventListener('pointercancel', cancel)
  window.addEventListener('keydown', key)
}
function move(e: PointerEvent) {
  const d = drag.value
  if (!d || e.pointerId !== d.pointer) return
  if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 7) return
  d.moved = true
  const u = toUnits(e)
  // Une pièce sortie de la réserve flotte au-dessus du doigt pour rester visible.
  d.x = u.x - d.dx; d.y = u.y - d.dy - d.lift
}
const without = (id: PieceId) => props.layout.filter(p => p.id !== id)
function drop(e: PointerEvent) {
  const d = drag.value
  if (!d || e.pointerId !== d.pointer) return
  if (d.moved) emit('update:layout', target.value ? [...without(d.id), target.value] : without(d.id))
  else if (d.from) turn(d.from)
  else place(d.id)
  cancel()
}
function cancel() {
  drag.value = null
  window.removeEventListener('pointermove', move)
  window.removeEventListener('pointerup', drop)
  window.removeEventListener('pointercancel', cancel)
  window.removeEventListener('keydown', key)
}
onBeforeUnmount(cancel)
function key(e: KeyboardEvent) {
  if (e.key.toLowerCase() === 'r' && drag.value) drag.value.rot = (drag.value.rot + 1) % 4
}
function turn(p: Placement) {
  const rot = (p.rot + 1) % 4, s = shapeOf(p.id, rot)
  emit('update:layout', [...without(p.id), { id: p.id, rot, x: Math.min(p.x, SIZE - s.w), y: Math.min(p.y, SIZE - s.h) }])
}
function onPieceKey(e: KeyboardEvent, p: Placement) {
  if (!props.editable || props.probing || props.crossing) return
  const d: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
  if (e.key === 'Enter' || e.key === ' ' || e.key.toLowerCase() === 'r') turn(p)
  else if (e.key === 'Delete' || e.key === 'Backspace') emit('update:layout', without(p.id))
  else if (d[e.key]) {
    const n = { ...p, x: p.x + d[e.key][0], y: p.y + d[e.key][1] }
    if (inBounds(n)) emit('update:layout', props.layout.map(q => (q.id === p.id ? n : q)))
  } else return
  e.preventDefault()
}
/** Appui simple dans la réserve : première place libre en partant du centre. */
function place(id: PieceId) {
  const s = shapeOf(id, 0)
  let best: Placement | null = null, score = Infinity
  for (let y = 0; y + s.h <= SIZE; y++) for (let x = 0; x + s.w <= SIZE; x++) {
    const p = { id, x, y, rot: 0 }, d = Math.hypot(x + s.w / 2 - SIZE / 2, y + s.h / 2 - SIZE / 2)
    if (d < score && !layoutIssues([...props.layout.filter(q => !bad.value.has(q.id)), p], false).length) { best = p; score = d }
  }
  emit('update:layout', [...props.layout, best ?? { id, x: 3, y: 3, rot: 0 }])
}
// ---- croix : un appui coche ou décoche, un glissé continue le même geste
let paint: { add: boolean; pointer: number; last: number } | null = null
function cellAt(e: PointerEvent) {
  const u = toUnits(e), x = Math.floor(u.x), y = Math.floor(u.y)
  return x < 0 || y < 0 || x >= SIZE || y >= SIZE ? -1 : y * SIZE + x
}
function paintStart(e: PointerEvent) {
  if (!props.crossing || paint || e.button > 0) return
  const c = cellAt(e)
  if (c < 0) return
  paint = { add: !props.marks?.includes(c), pointer: e.pointerId, last: -1 }
  paintMove(e)
}
function paintMove(e: PointerEvent) {
  if (!paint || e.pointerId !== paint.pointer) return
  const c = cellAt(e)
  if (c < 0 || c === paint.last) return
  paint.last = c
  const m = props.marks ?? [], has = m.includes(c)
  if (paint.add && !has) emit('update:marks', [...m, c])
  else if (!paint.add && has) emit('update:marks', m.filter(x => x !== c))
}
function paintEnd(e: PointerEvent) { if (e.pointerId === paint?.pointer) paint = null }

function tapCell(c: number) { if (props.probing) emit('cell', c) }
</script>

<template>
  <div class="plateau">
    <svg ref="svg" class="grille" :class="{ editable, probing, crossing }" :viewBox="`-1 -1 ${UNITS} ${UNITS}`" role="group" :aria-label="label"
      @pointerdown="paintStart" @pointermove="paintMove" @pointerup="paintEnd" @pointercancel="paintEnd">
      <rect x="-.04" y="-.04" :width="SIZE + .08" :height="SIZE + .08" rx=".12" fill="#062d35" />
      <g v-for="c in cells" :key="c">
        <rect
          class="case" :x="(c % 9) + .02" :y="Math.floor(c / 9) + .02" width=".96" height=".96" rx=".08"
          :fill="c % 2 ? '#0a4651' : '#0c4e5a'" @click="tapCell(c)"
        />
        <path v-if="marks?.includes(c) || sureEmpty?.includes(c)" class="croix" :class="{ sure: sureEmpty?.includes(c) }" :d="`M${(c % 9) + .3} ${Math.floor(c / 9) + .3}l.4 .4m0-.4l-.4 .4`" />
      </g>

      <g v-for="p in layout" :key="p.id" class="piece" :class="{ tenue: drag?.id === p.id && drag.moved }" :transform="`translate(${p.x} ${p.y})`"
        :role="editable && !probing && !crossing ? 'button' : 'img'" :tabindex="editable && !probing && !crossing ? 0 : undefined"
        :aria-label="`${PIECES[p.id].name} en ${cellLabel(p.y * 9 + p.x)}${editable ? ' : Entrée pour tourner, flèches pour déplacer' : ''}`"
        @pointerdown="grab($event, p.id, p)" @keydown="onPieceKey($event, p)">
        <Creature :id="p.id" :rot="p.rot" :bad="bad.has(p.id)" />
      </g>

      <g v-for="e in probes" :key="'s' + e.cell" class="sonde" :transform="`translate(${(e.cell % 9) + .5} ${Math.floor(e.cell / 9) + .5})`">
        <template v-if="e.kind === 0"><circle r=".2" fill="none" stroke="#fff3d9" stroke-width=".06" /><path d="M-.14 .14L.14-.14" stroke="#fff3d9" stroke-width=".06" /></template>
        <circle v-else r=".22" :fill="KIND_LABEL[e.kind].hex" stroke="#fff3d9" stroke-width=".08" />
        <circle v-if="wrongCells?.includes(e.cell)" cx=".3" cy="-.3" r=".13" fill="#ff2d2d" stroke="#fff" stroke-width=".05" />
      </g>

      <rect v-if="selCell != null" class="viseur" :x="(selCell % 9) + .06" :y="Math.floor(selCell / 9) + .06" width=".88" height=".88" rx=".14" />

      <g v-if="segments.length" class="rayon" :key="path!.points.map(p => p.x + ',' + p.y).join()">
        <line v-for="(s, i) in segments" :key="i" :x1="s.a.x" :y1="s.a.y" :x2="s.b.x" :y2="s.b.y" :stroke="s.hex"
          :style="{ '--l': s.len, animationDelay: s.delay + 's', animationDuration: s.dur + 's' }" />
      </g>

      <g v-for="q in ports" :key="q.p" class="port" :class="{ actif: portsActive, invite: portsInvite && !q.hit, vu: q.hit, choisi: selPort === q.p || (path && path.result.exit === q.p) }"
        :role="portsActive ? 'button' : undefined" :tabindex="portsActive ? 0 : undefined"
        :aria-label="q.hit ? `${q.name}, déjà lu : ${q.hit.text}` : `Port ${q.name}`"
        @click="portsActive && emit('port', q.p)" @keydown.enter.prevent="portsActive && emit('port', q.p)">
        <rect :x="q.x" :y="q.y" width="1" height="1" fill="transparent" />
        <rect class="fond" :x="q.x + .06" :y="q.y + .06" width=".88" height=".88" rx=".24" :fill="q.hit?.hex ?? '#0b5560'" />
        <text :x="q.x + .5" :y="q.y + .63" :fill="q.ink" text-anchor="middle" :font-size="q.hit && q.hit.text.length === 1 ? .52 : .37">{{ q.hit?.text ?? q.name }}</text>
        <circle v-if="wrongPorts?.includes(q.p)" :cx="q.x + .86" :cy="q.y + .14" r=".15" fill="#ff2d2d" stroke="#fff" stroke-width=".05" />
      </g>

      <g v-if="drag?.moved" class="vol">
        <g v-if="target" :transform="`translate(${target.x} ${target.y})`" opacity=".4"><Creature :id="target.id" :rot="target.rot" /></g>
        <g :transform="`translate(${drag.x} ${drag.y})`"><Creature :id="drag.id" :rot="drag.rot" /></g>
      </g>
    </svg>

    <div v-if="crossing" class="reserve">
      <p class="doux">Touchez une case, ou glissez sur plusieurs.</p>
      <button type="button" class="effacer" :disabled="!marks?.length" @click="emit('update:marks', [])">Tout effacer</button>
    </div>
    <div v-else-if="editable && set" class="reserve" aria-label="Créatures à placer">
      <button v-for="id in spare" :key="id" type="button" :title="PIECES[id].name" :aria-label="`Placer ${PIECES[id].name}`"
        :class="{ tenue: drag?.id === id && drag.moved }" @pointerdown="grab($event, id, null)" @keydown.enter.prevent="place(id)">
        <svg :viewBox="`-.1 -.1 ${shapeOf(id, 0).w + .2} ${shapeOf(id, 0).h + .2}`" :style="{ width: shapeOf(id, 0).w * 17 + 'px' }"><Creature :id="id" /></svg>
      </button>
      <p v-if="!spare.length" class="doux">Touchez une créature pour la tourner, glissez-la pour la déplacer.</p>
    </div>
  </div>
</template>

<style scoped>
.plateau { display: grid; gap: 8px; justify-items: center; width: 100%; }
.grille { width: 100%; max-width: var(--plateau, 560px); aspect-ratio: 1; display: block; overflow: visible; user-select: none; -webkit-user-select: none; position: relative; z-index: 2; }
/* touch-action n'agit que sur le <svg> lui-même, pas sur ses groupes. */
.grille.editable { touch-action: none; }
.grille.editable .piece { cursor: grab; }
.grille.probing .piece, .grille.crossing .piece { opacity: .45; pointer-events: none; }
.grille:not(.editable) .piece { pointer-events: none; }
.probing .case, .crossing .case { cursor: pointer; }
.croix { stroke: var(--creme); stroke-width: .09; stroke-linecap: round; pointer-events: none; }
.croix.sure { stroke: #6fb0b3; stroke-width: .07; }
.port .fond { stroke: #1f6f79; stroke-width: .04; }
.port.vu .fond { stroke: #fff3d9; stroke-width: .05; }
.port.actif { cursor: pointer; }
.port.invite .fond { fill: #14707b; stroke: var(--soleil); stroke-width: .06; }
.port.actif:hover:not(.vu) .fond { fill: #12707c; }
.port.choisi .fond { stroke: var(--corail); stroke-width: .12; }
.port text { font-family: var(--texte); font-weight: 700; pointer-events: none; }
.port, .piece { outline: none !important; }
.port:focus-visible .fond { stroke: var(--soleil); stroke-width: .12; }
.piece:focus-visible { outline: none; filter: drop-shadow(0 0 .08px #ffc91f) drop-shadow(0 0 .08px #ffc91f); }
.tenue { opacity: .15; }
.sonde, .vol, .rayon, .viseur { pointer-events: none; }
.viseur { fill: none; stroke: var(--corail); stroke-width: .12; }
.rayon line { stroke-width: .16; stroke-linecap: round; stroke-dasharray: var(--l) 99; animation: trait linear both; }
@keyframes trait { from { stroke-dashoffset: var(--l); stroke-opacity: 0; } 1% { stroke-opacity: 1; } to { stroke-dashoffset: 0; } }
.reserve { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; justify-content: center; min-height: 58px; }
.reserve button { height: 56px; min-width: 44px; padding: 6px; border-radius: 12px; background: var(--fond); display: grid; place-items: center; touch-action: none; cursor: grab; }
.reserve .effacer { height: 44px; padding: 0 14px; font-weight: 700; cursor: pointer; touch-action: manipulation; }
.reserve .effacer:disabled { opacity: .5; }
.reserve svg { display: block; overflow: visible; pointer-events: none; }
.reserve p { font-size: 14px; text-align: center; }
</style>
