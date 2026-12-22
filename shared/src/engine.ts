/** Moteur de Noctiluque : géométrie, rayons et règles de placement. Aucune dépendance. */

export const SIZE = 9
export const CELLS = SIZE * SIZE
export const PORTS = SIZE * 4

/** Pigments : un rayon cumule ceux des créatures touchées. */
export const RED = 1
export const YELLOW = 2
export const BLUE = 4
export const WHITE = 8
/** La Méduse dévie sans colorer ; l'Encre absorbe. */
export const CLEAR = 16
export const INK = 32
export const PIGMENTS = RED | YELLOW | BLUE | WHITE

/** Forme d'une case : pleine, ou demi-case dont le coin nommé est plein. */
export const FULL = 1
export const NW = 2
export const NE = 3
export const SE = 4
export const SW = 5

export type PieceId = 'corail' | 'soufre' | 'lagon' | 'nacre' | 'perle' | 'meduse' | 'encre'

export interface PieceDef {
  id: PieceId
  name: string
  kind: number
  /** Dessin : # plein, a/b/c/d = coin plein NO/NE/SE/SO, . vide */
  rows: string[]
}

export const PIECES: Record<PieceId, PieceDef> = {
  corail: { id: 'corail', name: 'Corail', kind: RED, rows: ['cd.', '##d'] },
  soufre: { id: 'soufre', name: 'Soufre', kind: YELLOW, rows: ['c#', 'b#'] },
  lagon: { id: 'lagon', name: 'Lagon', kind: BLUE, rows: ['##d', '.ba'] },
  nacre: { id: 'nacre', name: 'Nacre', kind: WHITE, rows: ['c', '#'] },
  perle: { id: 'perle', name: 'Perle', kind: WHITE, rows: ['cd'] },
  meduse: { id: 'meduse', name: 'Méduse', kind: CLEAR, rows: ['c#d', 'b.a'] },
  encre: { id: 'encre', name: 'Encre', kind: INK, rows: ['#.', '##'] },
}

export interface GameOptions {
  meduse: boolean
  encre: boolean
  /** Compare l'hypothèse du joueur aux réponses déjà reçues. */
  assist: boolean
  /** Autorise à demander le contenu d'une case, en plus des rayons. */
  sonde?: boolean
}

export interface Placement { id: PieceId; x: number; y: number; rot: number }
export type Layout = Placement[]

export function pieceSet(o: Pick<GameOptions, 'meduse' | 'encre'>): PieceId[] {
  const ids: PieceId[] = ['corail', 'soufre', 'lagon', 'nacre', 'perle']
  if (o.meduse) ids.push('meduse')
  if (o.encre) ids.push('encre')
  return ids
}

export interface ShapeCell { x: number; y: number; s: number }
export interface Shape { w: number; h: number; cells: ShapeCell[] }

const CHAR: Record<string, number> = { '#': FULL, a: NW, b: NE, c: SE, d: SW }
const rotShape = (s: number) => (s === FULL ? FULL : s === SW ? NW : s + 1)

const shapeCache = new Map<string, Shape>()
/** Forme d'une pièce après `rot` quarts de tour horaires. */
export function shapeOf(id: PieceId, rot: number): Shape {
  const r = ((rot % 4) + 4) % 4
  const key = id + r
  const hit = shapeCache.get(key)
  if (hit) return hit
  let shape: Shape
  if (r === 0) {
    const rows = PIECES[id].rows
    const cells: ShapeCell[] = []
    rows.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') cells.push({ x, y, s: CHAR[c] }) }))
    shape = { w: rows[0].length, h: rows.length, cells }
  } else {
    const p = shapeOf(id, r - 1)
    shape = { w: p.h, h: p.w, cells: p.cells.map(c => ({ x: p.h - 1 - c.y, y: c.x, s: rotShape(c.s) })) }
  }
  shapeCache.set(key, shape)
  return shape
}

/** Grille compacte : 0 = vide, sinon forme | genre << 3. */
export type Grid = Uint16Array

export function inBounds(p: Placement): boolean {
  const s = shapeOf(p.id, p.rot)
  return p.x >= 0 && p.y >= 0 && p.x + s.w <= SIZE && p.y + s.h <= SIZE
}

export function toGrid(layout: Layout): Grid {
  const g = new Uint16Array(CELLS)
  for (const p of layout) {
    if (!inBounds(p)) continue
    for (const c of shapeOf(p.id, p.rot).cells) g[(p.y + c.y) * SIZE + p.x + c.x] = c.s | (PIECES[p.id].kind << 3)
  }
  return g
}

// Directions : 0 nord, 1 est, 2 sud, 3 ouest
const DX = [0, 1, 0, -1]
const DY = [-1, 0, 1, 0]
/** TURN[forme * 4 + direction] = nouvelle direction, ou -1 si le rayon revient sur ses pas. */
const TURN = new Int8Array(24).fill(-1)
TURN[NW * 4 + 3] = 2; TURN[NW * 4 + 0] = 1
TURN[NE * 4 + 1] = 2; TURN[NE * 4 + 0] = 3
TURN[SE * 4 + 1] = 0; TURN[SE * 4 + 2] = 3
TURN[SW * 4 + 3] = 0; TURN[SW * 4 + 2] = 1

/** SOLID[forme] = côtés entièrement pleins (bit = direction). */
const SOLID = [0, 0b1111, 0b1001, 0b0011, 0b0110, 0b1100]

/** Ports 0-8 nord, 9-17 est, 18-26 sud, 27-35 ouest. */
export function portStart(port: number): { x: number; y: number; d: number } {
  const i = port % SIZE
  switch ((port / SIZE) | 0) {
    case 0: return { x: i, y: 0, d: 2 }
    case 1: return { x: SIZE - 1, y: i, d: 3 }
    case 2: return { x: i, y: SIZE - 1, d: 0 }
    default: return { x: 0, y: i, d: 1 }
  }
}
export const portLabel = (port: number) => 'NESO'[(port / SIZE) | 0] + ((port % SIZE) + 1)
export const cellLabel = (cell: number) => 'ABCDEFGHI'[cell % SIZE] + (((cell / SIZE) | 0) + 1)

function exitPort(x: number, y: number, d: number): number {
  return d === 0 ? x : d === 1 ? SIZE + y : d === 2 ? 2 * SIZE + x : 3 * SIZE + y
}

const START = Array.from({ length: PORTS }, (_, p) => portStart(p))
export const ABSORBED = 255

/** Lance un rayon : sortie | pigments << 8. Sortie = ABSORBED si l'Encre l'avale. */
export function castFast(g: Grid, port: number): number {
  const s = START[port]
  let x = s.x, y = s.y, d = s.d, mask = 0
  for (;;) {
    const v = g[y * SIZE + x]
    if (v !== 0) {
      const kind = v >> 3
      if (kind === INK) return ABSORBED
      mask |= kind & PIGMENTS
      const t = TURN[(v & 7) * 4 + d]
      if (t < 0) return port | (mask << 8)
      d = t
    }
    x += DX[d]; y += DY[d]
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return exitPort(x < 0 ? 0 : x >= SIZE ? SIZE - 1 : x, y < 0 ? 0 : y >= SIZE ? SIZE - 1 : y, d) | (mask << 8)
  }
}

export interface RayResult { exit: number | null; mask: number }
export function cast(g: Grid, port: number): RayResult {
  const r = castFast(g, port)
  return (r & 255) === ABSORBED ? { exit: null, mask: 0 } : { exit: r & 255, mask: r >> 8 }
}

export interface RayPath { points: { x: number; y: number; mask: number }[]; cells: number[]; result: RayResult }
/** Même calcul avec le tracé, en unités de case (les ports sont à une demi-case du bord). */
export function tracePath(g: Grid, port: number): RayPath {
  const s = portStart(port)
  let { x, y, d } = s
  let mask = 0
  const cells: number[] = []
  const points = [{ x: x + 0.5 - DX[d], y: y + 0.5 - DY[d], mask: 0 }]
  for (;;) {
    const v = g[y * SIZE + x]
    if (v !== 0) {
      cells.push(y * SIZE + x)
      const kind = v >> 3
      const t = TURN[(v & 7) * 4 + d]
      if (kind === INK || t < 0) {
        const edge = { x: x + 0.5 - DX[d] / 2, y: y + 0.5 - DY[d] / 2 }
        if (kind === INK) {
          points.push({ ...edge, mask })
          return { points, cells, result: { exit: null, mask: 0 } }
        }
        mask |= kind & PIGMENTS
        const back = points.slice().reverse()
        points.push({ ...edge, mask })
        for (const b of back) points.push({ x: b.x, y: b.y, mask })
        return { points, cells, result: { exit: port, mask } }
      }
      mask |= kind & PIGMENTS
      points.push({ x: x + 0.5, y: y + 0.5, mask })
      d = t
    }
    const nx = x + DX[d], ny = y + DY[d]
    if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) {
      points.push({ x: nx + 0.5, y: ny + 0.5, mask })
      return { points, cells, result: { exit: exitPort(x, y, d), mask } }
    }
    x = nx; y = ny
  }
}

/** Genre de créature dans une case (0 = eau libre). */
export const probe = (g: Grid, cell: number) => g[cell] >> 3

export interface LayoutIssue { id: PieceId; reason: 'bord' | 'chevauchement' | 'contact' | 'cachee' }

/** Liste les pièces mal placées. Une disposition complète et sans problème est jouable. */
export function layoutIssues(layout: Layout, checkHidden = true): LayoutIssue[] {
  const issues: LayoutIssue[] = []
  const owner = new Int8Array(CELLS).fill(-1)
  const shape = new Uint8Array(CELLS)
  const bad = new Set<string>()
  const add = (i: number, reason: LayoutIssue['reason']) => {
    if (bad.has(i + reason)) return
    bad.add(i + reason); issues.push({ id: layout[i].id, reason })
  }
  layout.forEach((p, i) => {
    if (!inBounds(p)) return add(i, 'bord')
    for (const c of shapeOf(p.id, p.rot).cells) {
      const k = (p.y + c.y) * SIZE + p.x + c.x
      if (owner[k] >= 0) { add(i, 'chevauchement'); add(owner[k], 'chevauchement') }
      owner[k] = i; shape[k] = c.s
    }
  })
  for (let k = 0; k < CELLS; k++) {
    if (owner[k] < 0) continue
    if (k % SIZE < SIZE - 1) touch(k, k + 1, 1)
    if (k + SIZE < CELLS) touch(k, k + SIZE, 2)
  }
  function touch(a: number, b: number, d: number) {
    if (owner[b] < 0 || owner[a] === owner[b]) return
    if (SOLID[shape[a]] & (1 << d) && SOLID[shape[b]] & (1 << ((d + 2) % 4))) { add(owner[a], 'contact'); add(owner[b], 'contact') }
  }
  if (checkHidden && !issues.length) {
    const g = toGrid(layout)
    const seen = new Set<number>()
    for (let p = 0; p < PORTS; p++) for (const c of tracePath(g, p).cells) seen.add(owner[c])
    layout.forEach((_, i) => { if (!seen.has(i)) add(i, 'cachee') })
  }
  return issues
}

export function isComplete(layout: Layout, set: PieceId[]): boolean {
  return layout.length === set.length && set.every(id => layout.some(p => p.id === id))
}
export const isValidLayout = (layout: Layout, set: PieceId[]) => isComplete(layout, set) && layoutIssues(layout).length === 0

/** Empreinte de tout ce qu'on peut observer : deux dispositions de même empreinte sont indiscernables. */
export function signature(layout: Layout, sonde = true): string {
  const g = toGrid(layout)
  let s = ''
  for (let p = 0; p < PORTS; p++) s += String.fromCharCode(castFast(g, p) + 32)
  if (sonde) for (let c = 0; c < CELLS; c++) s += String.fromCharCode((g[c] >> 3) + 32)
  return s
}

export type Rng = () => number
/** Générateur pseudo-aléatoire à graine (mulberry32). */
export function seeded(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export function hashSeed(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

export function randomLayout(set: PieceId[], rng: Rng = Math.random): Layout {
  for (;;) {
    const layout: Layout = []
    for (const id of [...set].reverse()) {
      for (let tries = 0; tries < 60; tries++) {
        const rot = (rng() * 4) | 0
        const s = shapeOf(id, rot)
        const p: Placement = { id, rot, x: (rng() * (SIZE - s.w + 1)) | 0, y: (rng() * (SIZE - s.h + 1)) | 0 }
        if (!layoutIssues([...layout, p], false).length) { layout.push(p); break }
      }
    }
    if (isValidLayout(layout, set)) return layout.reverse()
  }
}

export interface Tint { name: string; hex: string }
export const TINTS: Record<number, Tint> = {
  0: { name: 'limpide', hex: '#bfe9ee' },
  [WHITE]: { name: 'blanc', hex: '#ffffff' },
  [RED]: { name: 'rouge', hex: '#ee4035' },
  [YELLOW]: { name: 'jaune', hex: '#ffc91f' },
  [BLUE]: { name: 'bleu', hex: '#2f7df6' },
  [RED | WHITE]: { name: 'rose', hex: '#ff9dba' },
  [YELLOW | WHITE]: { name: 'jaune pâle', hex: '#fff1a1' },
  [BLUE | WHITE]: { name: 'bleu ciel', hex: '#93c8ff' },
  [RED | YELLOW]: { name: 'orange', hex: '#ff8a1f' },
  [RED | BLUE]: { name: 'violet', hex: '#8b45d6' },
  [YELLOW | BLUE]: { name: 'vert', hex: '#2fae5d' },
  [RED | YELLOW | WHITE]: { name: 'pêche', hex: '#ffc794' },
  [RED | BLUE | WHITE]: { name: 'lilas', hex: '#cda6f5' },
  [YELLOW | BLUE | WHITE]: { name: 'menthe', hex: '#a3e8b5' },
  [RED | YELLOW | BLUE]: { name: 'brun', hex: '#8a5a3c' },
  [RED | YELLOW | BLUE | WHITE]: { name: 'gris', hex: '#a3adb0' },
}
export const KIND_LABEL: Record<number, Tint> = {
  0: { name: 'eau libre', hex: 'transparent' },
  [RED]: { name: 'rouge', hex: '#ee4035' },
  [YELLOW]: { name: 'jaune', hex: '#ffc91f' },
  [BLUE]: { name: 'bleu', hex: '#2f7df6' },
  [WHITE]: { name: 'blanc', hex: '#ffffff' },
  [CLEAR]: { name: 'Méduse', hex: '#bfe9ee' },
  [INK]: { name: 'Encre', hex: '#10141f' },
}
