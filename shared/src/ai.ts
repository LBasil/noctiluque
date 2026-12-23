/**
 * Adversaire artificiel. Il ne reçoit que ses propres questions et réponses :
 * il cherche des dispositions compatibles (recuit simulé), puis pose la question
 * qui départage le mieux les hypothèses restantes.
 */
import {
  CELLS, PIECES, PORTS, SIZE, castFast, isValidLayout, layoutIssues, pieceSet, randomLayout, shapeOf, signature, toGrid,
  ABSORBED, type GameOptions, type Grid, type Layout, type PieceId, type Placement, type Rng,
} from './engine'
import type { Action, LogEntry } from './match'

export type Level = 'facile' | 'normal' | 'expert'

interface Slot { p: Placement; cells: number[]; codes: number[] }
const slotCache = new Map<PieceId, Slot[]>()
function slots(id: PieceId): Slot[] {
  let list = slotCache.get(id)
  if (list) return list
  list = []
  for (let rot = 0; rot < 4; rot++) {
    const s = shapeOf(id, rot)
    for (let y = 0; y + s.h <= SIZE; y++) for (let x = 0; x + s.w <= SIZE; x++) {
      list.push({
        p: { id, x, y, rot },
        cells: s.cells.map(c => (y + c.y) * SIZE + x + c.x),
        codes: s.cells.map(c => c.s | (PIECES[id].kind << 3)),
      })
    }
  }
  slotCache.set(id, list)
  return list
}

const SOLID = [0, 15, 9, 3, 6, 12]
/** Une pièce peut-elle entrer dans la grille sans chevaucher ni coller une autre ? */
function fits(g: Grid, s: Slot): boolean {
  for (let i = 0; i < s.cells.length; i++) if (g[s.cells[i]]) return false
  for (let i = 0; i < s.cells.length; i++) {
    const c = s.cells[i], m = SOLID[s.codes[i] & 7], x = c % SIZE
    if (m & 1 && c >= SIZE && SOLID[g[c - SIZE] & 7] & 4) return false
    if (m & 2 && x < SIZE - 1 && SOLID[g[c + 1] & 7] & 8) return false
    if (m & 4 && c + SIZE < CELLS && SOLID[g[c + SIZE] & 7] & 1) return false
    if (m & 8 && x > 0 && SOLID[g[c - 1] & 7] & 2) return false
  }
  return true
}
const put = (g: Grid, s: Slot) => { for (let i = 0; i < s.cells.length; i++) g[s.cells[i]] = s.codes[i] }
const clear = (g: Grid, s: Slot) => { for (let i = 0; i < s.cells.length; i++) g[s.cells[i]] = 0 }

interface Obs { ray: boolean; at: number; want: number }
const toObs = (log: LogEntry[]): Obs[] => log.flatMap((e): Obs[] =>
  e.t === 'ray' ? [{ ray: true, at: e.port, want: e.exit === null ? ABSORBED : e.exit | (e.mask << 8) }]
    : e.t === 'cell' ? [{ ray: false, at: e.cell, want: e.kind }] : [])

const BITS = Array.from({ length: 16 }, (_, i) => (i & 1) + ((i >> 1) & 1) + ((i >> 2) & 1) + ((i >> 3) & 1))
function energy(g: Grid, obs: Obs[]): number {
  let e = 0
  for (let i = 0; i < obs.length; i++) {
    const o = obs[i]
    if (o.ray) {
      const r = castFast(g, o.at)
      if (r !== o.want) e += ((r & 255) !== (o.want & 255) ? 1 : 0) + 0.35 * BITS[(r >> 8) ^ (o.want >> 8)]
    } else if (g[o.at] >> 3 !== o.want) e += 1
  }
  return e
}

export interface Search { found: Layout[]; classes: number; hits: number; runs: number }

/** Échantillonne des dispositions compatibles avec les réponses reçues. */
export function sample(log: LogEntry[], set: PieceId[], ms: number, max: number, rng: Rng = Math.random, sonde = true): Search {
  const obs = toObs(log)
  const found = new Map<string, Layout>()
  // Une proposition refusée est une information : on ne la refait pas.
  const refused = new Set(log.flatMap(e => (e.t === 'guess' && !e.ok && e.layout ? [signature(e.layout, sonde)] : [])))
  const all = set.map(slots)
  const deadline = Date.now() + ms
  let hits = 0, runs = 0
  while (found.size < max && Date.now() < deadline) {
    runs++
    const start = randomLayout(set, rng)
    const cur = set.map((id, i) => {
      const p = start.find(q => q.id === id)!
      return all[i].find(s => s.p.x === p.x && s.p.y === p.y && s.p.rot === p.rot)!
    })
    const g = toGrid(start)
    let e = energy(g, obs)
    const steps = 14000
    let extra = 0
    for (let k = 0; k < steps; k++) {
      if (e < 0.01) {
        const layout = cur.map(s => s.p)
        if (!layoutIssues(layout).length) {
          const sig = signature(layout, sonde)
          if (!refused.has(sig)) {
            if (!found.has(sig)) found.set(sig, layout.map(p => ({ ...p })))
            if (!extra) { hits++; extra = k + 700 }
          }
          if (found.size >= max) break
        }
      }
      // Après un succès, on se promène un peu autour puis on repart d'ailleurs.
      if (extra && k > extra) break
      if ((k & 1023) === 1023 && Date.now() > deadline) break
      const temp = extra ? 0.3 : 0.75 * (1 - k / steps) + 0.12
      const i = (rng() * cur.length) | 0
      const old = cur[i]
      const list = all[i]
      let next: Slot
      if (rng() < 0.55) {
        // Petit déplacement ou rotation sur place
        const p = old.p
        const rot = rng() < 0.4 ? (rng() * 4) | 0 : p.rot
        const x = p.x + ((rng() * 3) | 0) - 1, y = p.y + ((rng() * 3) | 0) - 1
        const s = shapeOf(p.id, rot)
        if (x < 0 || y < 0 || x + s.w > SIZE || y + s.h > SIZE) continue
        // Les rotations sont rangées par blocs : l'indice se calcule directement.
        let base = 0
        for (let r = 0; r < rot; r++) { const q = shapeOf(p.id, r); base += (SIZE - q.w + 1) * (SIZE - q.h + 1) }
        next = list[base + y * (SIZE - s.w + 1) + x]
      } else next = list[(rng() * list.length) | 0]
      if (next === old) continue
      clear(g, old)
      if (!fits(g, next)) { put(g, old); continue }
      put(g, next)
      const ne = energy(g, obs)
      if (ne <= e || rng() < Math.exp((e - ne) / temp)) { cur[i] = next; e = ne } else { clear(g, next); put(g, old) }
    }
  }
  return { found: [...found.values()], classes: found.size, hits, runs }
}

export interface AiInput { log: LogEntry[]; options: Pick<GameOptions, 'meduse' | 'encre' | 'sonde'>; level: Level; lastChance: boolean }

const TUNING: Record<Level, { ms: number; max: number; sure: number }> = {
  facile: { ms: 700, max: 10, sure: 4 },
  normal: { ms: 900, max: 20, sure: 6 },
  expert: { ms: 1600, max: 260, sure: 10 },
}

export interface Decision { action: Action; located: number }

/** Pièces placées au même endroit dans au moins 80 % des hypothèses. */
export function countLocated(found: Layout[], set: PieceId[]): number {
  if (!found.length) return 0
  return set.filter(id => {
    const n = new Map<string, number>()
    for (const l of found) { const p = l.find(q => q.id === id)!, k = `${p.x},${p.y},${p.rot}`; n.set(k, (n.get(k) ?? 0) + 1) }
    return Math.max(...n.values()) >= found.length * 0.8
  }).length
}

export const decide = (input: AiInput, rng: Rng = Math.random, speed = 1): Action => think(input, rng, speed).action

/** Choisit le prochain coup à partir des seules informations légitimes. */
export function think(input: AiInput, rng: Rng = Math.random, speed = 1): Decision {
  let located = 0
  const action = choose(input, rng, speed, (found, set) => { located = countLocated(found, set) })
  return { action, located }
}

function choose(input: AiInput, rng: Rng, speed: number, report: (found: Layout[], set: PieceId[]) => void): Action {
  const { log, level, lastChance } = input
  const set = pieceSet(input.options)
  const t = TUNING[level]
  const sonde = !!input.options.sonde
  const asked = new Set<string>()
  for (const e of log) {
    if (e.t === 'ray') { asked.add('r' + e.port); if (e.exit !== null) asked.add('r' + e.exit) }
    if (e.t === 'cell') asked.add('c' + e.cell)
  }
  const questions = log.filter(e => e.t !== 'guess').length
  // Rien à déduire au tout début : on ouvre au hasard.
  if (questions < 2 && !lastChance) return randomRay(asked, rng, sonde)

  const res = sample(log, set, t.ms * speed, t.max, rng, sonde)
  // Trop peu d'hypothèses indépendantes ne prouvent rien.
  if (res.hits > 1) report(res.found, set)
  if (lastChance) return res.found.length ? { a: 'guess', layout: pick(res.found, rng) } : { a: 'pass' }
  // Une seule hypothèse, retrouvée plusieurs fois depuis des départs différents : on se lance.
  // Plus la partie avance, plus la recherche est difficile : on exige moins de confirmations.
  const exhausted = !sonde && Array.from({ length: PORTS }, (_, p) => p).every(p => asked.has('r' + p))
  const sure = exhausted ? 1 : questions > 22 ? 2 : t.sure
  if (res.classes === 1 && res.hits >= sure && isValidLayout(res.found[0], set)) return { a: 'guess', layout: res.found[0] }

  if (res.found.length < 2 || (level === 'facile' && rng() < 0.85)) return randomRay(asked, rng, sonde)
  const grids = res.found.map(toGrid)
  const scored: { action: Action; h: number }[] = []
  for (let p = 0; p < PORTS; p++) if (!asked.has('r' + p)) scored.push({ action: { a: 'ray', port: p }, h: entropy(grids.map(g => castFast(g, p))) })
  if (sonde) for (let c = 0; c < CELLS; c++) if (!asked.has('c' + c)) scored.push({ action: { a: 'cell', cell: c }, h: entropy(grids.map(g => g[c] >> 3)) })
  scored.sort((a, b) => b.h - a.h)
  const width = level === 'expert' ? 1 : level === 'normal' ? 12 : 20
  const useful = scored.slice(0, width).filter(s => s.h > 0)
  return useful.length ? pick(useful, rng).action : randomRay(asked, rng, sonde)
}

function entropy(values: number[]): number {
  const n = new Map<number, number>()
  for (const v of values) n.set(v, (n.get(v) ?? 0) + 1)
  let h = 0
  for (const k of n.values()) { const p = k / values.length; h -= p * Math.log2(p) }
  return h
}
const pick = <T,>(a: T[], rng: Rng): T => a[(rng() * a.length) | 0]
function randomRay(asked: Set<string>, rng: Rng, sonde: boolean): Action {
  const free: number[] = []
  for (let p = 0; p < PORTS; p++) if (!asked.has('r' + p)) free.push(p)
  if (free.length) return { a: 'ray', port: pick(free, rng) }
  // Tous les ports sont connus : on rejoue un rayon en attendant de conclure.
  if (!sonde) return { a: 'ray', port: (rng() * PORTS) | 0 }
  const cells: number[] = []
  for (let c = 0; c < CELLS; c++) if (!asked.has('c' + c)) cells.push(c)
  return { a: 'cell', cell: cells.length ? pick(cells, rng) : 0 }
}
