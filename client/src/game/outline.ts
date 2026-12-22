import { FULL, NE, NW, SE, SW, shapeOf, type PieceId } from '../../../shared/src/engine'

const POLY: Record<number, number[][]> = {
  [FULL]: [[0, 0], [1, 0], [1, 1], [0, 1]],
  [NW]: [[0, 0], [1, 0], [0, 1]],
  [NE]: [[0, 0], [1, 0], [1, 1]],
  [SE]: [[1, 0], [1, 1], [0, 1]],
  [SW]: [[0, 0], [1, 1], [0, 1]],
}
const cache = new Map<string, { d: string; eyes: { x: number; y: number } }>()

/** Contour d'une pièce : on réunit ses cases en supprimant les arêtes partagées. */
export function outline(id: PieceId, rot: number) {
  const key = id + rot
  const hit = cache.get(key)
  if (hit) return hit
  const shape = shapeOf(id, rot)
  const edges = new Map<string, string>()
  for (const c of shape.cells) {
    const p = POLY[c.s].map(([x, y]) => `${x + c.x} ${y + c.y}`)
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length]
      if (edges.get(b + '>' + a)) edges.delete(b + '>' + a)
      else edges.set(a + '>' + b, b)
    })
  }
  let d = ''
  while (edges.size) {
    const [first] = edges.keys()
    const start = first.split('>')[0]
    let at = start
    d += 'M' + at
    do {
      const k = [...edges.keys()].find(e => e.startsWith(at + '>'))!
      at = edges.get(k)!
      edges.delete(k)
      d += at === start ? 'Z' : 'L' + at
    } while (at !== start)
  }
  // Les yeux vont dans la case pleine la plus haute, sinon au milieu de la pièce.
  const full = shape.cells.filter(c => c.s === FULL).sort((a, b) => a.y - b.y || a.x - b.x)[0]
  const eyes = full ? { x: full.x + 0.5, y: full.y + 0.5 } : { x: shape.w === 2 ? 1 : rot === 1 ? 0.33 : 0.67, y: shape.w === 2 ? (rot === 0 ? 0.66 : 0.34) : 1 }
  const out = { d, eyes }
  cache.set(key, out)
  return out
}
