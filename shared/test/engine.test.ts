import { describe, expect, it } from 'vitest'
import {
  ABSORBED, BLUE, CELLS, PORTS, RED, SIZE, WHITE, YELLOW, cast, castFast, isValidLayout, layoutIssues, pieceSet,
  portLabel, randomLayout, seeded, shapeOf, signature, toGrid, tracePath, type Layout,
} from '../src/engine'
import { Match, parseLayout } from '../src/match'
import { decide, sample } from '../src/ai'

const FULLSET = { meduse: true, encre: true, assist: true, sonde: true }
const port = (label: string) => 'NESO'.indexOf(label[0]) * SIZE + Number(label[1]) - 1
const shot = (l: Layout, from: string) => {
  const r = cast(toGrid(l), port(from))
  return [r.exit === null ? null : portLabel(r.exit), r.mask]
}

describe('rayons', () => {
  it('traversent une eau vide en ligne droite', () => {
    expect(shot([], 'N3')).toEqual(['S3', 0])
    expect(shot([], 'O7')).toEqual(['E7', 0])
  })
  it('tournent à angle droit sur une diagonale et prennent la couleur', () => {
    // Perle en D5-E5, pointe en haut : D5 = coin SE plein, E5 = coin SO plein
    const l: Layout = [{ id: 'perle', x: 3, y: 4, rot: 0 }]
    expect(shot(l, 'N4')).toEqual(['O5', WHITE])
    expect(shot(l, 'N5')).toEqual(['E5', WHITE])
    expect(shot(l, 'O5')).toEqual(['N4', WHITE])
    expect(shot(l, 'S4')).toEqual(['S4', WHITE]) // face plate : retour à l'envoyeur
  })
  it('mélangent les couleurs', () => {
    const l: Layout = [{ id: 'perle', x: 3, y: 4, rot: 0 }, { id: 'corail', x: 0, y: 4, rot: 0 }]
    const [, mask] = shot(l, 'N4')
    expect(mask).toBe(WHITE | RED)
  })
  it('la Méduse dévie sans colorer, l’Encre absorbe', () => {
    expect(shot([{ id: 'meduse', x: 3, y: 4, rot: 0 }], 'N4')).toEqual(['O5', 0])
    expect(shot([{ id: 'encre', x: 3, y: 4, rot: 0 }], 'N4')).toEqual([null, 0])
  })
  it('sont réversibles, et le tracé détaillé concorde avec le calcul rapide', () => {
    const rng = seeded(42)
    for (let i = 0; i < 300; i++) {
      const g = toGrid(randomLayout(pieceSet(FULLSET), rng))
      for (let p = 0; p < PORTS; p++) {
        const r = castFast(g, p)
        const t = tracePath(g, p).result
        if ((r & 255) === ABSORBED) { expect(t.exit).toBeNull(); continue }
        expect([t.exit, t.mask]).toEqual([r & 255, r >> 8])
        expect(castFast(g, r & 255)).toBe(p | (r & 0xff00))
      }
    }
  })
})

describe('placement', () => {
  it('quatre rotations ramènent la pièce de départ', () => {
    for (const id of pieceSet(FULLSET)) expect(shapeOf(id, 4)).toEqual(shapeOf(id, 0))
  })
  it('refuse bord, chevauchement et contact par une arête, accepte les coins', () => {
    expect(layoutIssues([{ id: 'corail', x: 7, y: 0, rot: 0 }])[0].reason).toBe('bord')
    expect(layoutIssues([{ id: 'soufre', x: 0, y: 0, rot: 0 }, { id: 'encre', x: 1, y: 1, rot: 0 }])[0].reason).toBe('chevauchement')
    expect(layoutIssues([{ id: 'soufre', x: 0, y: 0, rot: 0 }, { id: 'encre', x: 2, y: 0, rot: 0 }])[0].reason).toBe('contact')
    expect(layoutIssues([{ id: 'soufre', x: 0, y: 0, rot: 0 }, { id: 'encre', x: 2, y: 2, rot: 0 }])).toEqual([])
  })
  it('génère toujours des dispositions valides, avec ou sans les pièces spéciales', () => {
    const rng = seeded(1)
    for (const meduse of [false, true]) for (const encre of [false, true]) {
      const set = pieceSet({ meduse, encre })
      expect(set.length).toBe(5 + Number(meduse) + Number(encre))
      for (let i = 0; i < 100; i++) expect(isValidLayout(randomLayout(set, rng), set)).toBe(true)
    }
  })
  it('écarte les données réseau malformées', () => {
    expect(parseLayout('x')).toBeNull()
    expect(parseLayout([{ id: 'corail', x: -1, y: 0, rot: 0 }])).toBeNull()
    expect(parseLayout([{ id: '__proto__', x: 1, y: 0, rot: 0 }])).toBeNull()
  })
})

describe('partie', () => {
  const o = { meduse: false, encre: false, assist: true }
  const rng = seeded(9)
  const setup = () => {
    const m = new Match(o, ['A', 'B'], 0)
    const a = randomLayout(pieceSet(o), rng), b = randomLayout(pieceSet(o), rng)
    expect(m.act(0, { a: 'place', layout: a })).toBeNull()
    expect(m.phase).toBe('placement')
    expect(m.act(1, { a: 'place', layout: b })).toBeNull()
    expect(m.phase).toBe('jeu')
    return { m, a, b }
  }
  it('alterne les tours et ne révèle rien avant la fin', () => {
    const { m } = setup()
    expect(m.act(1, { a: 'ray', port: 0 })).toMatch(/tour/)
    expect(m.act(0, { a: 'ray', port: 99 })).toMatch(/inconnu/)
    expect(m.act(0, { a: 'ray', port: 0 })).toBeNull()
    expect(m.turn).toBe(1)
    expect(m.view(0).seats[1].layout).toBeNull()
    expect(m.view(1).seats[0].layout).toBeNull()
  })
  it('donne une dernière chance au second joueur', () => {
    const { m, a, b } = setup()
    m.act(0, { a: 'guess', layout: b })
    expect(m.lastChance).toBe(true)
    expect(m.act(1, { a: 'ray', port: 1 })).toMatch(/Dernière chance/)
    m.act(1, { a: 'guess', layout: a })
    expect(m.winner).toBe('egalite')
  })
  it('deux erreurs font perdre, et la proposition ratée reste privée', () => {
    const { m, a, b } = setup()
    let wrong = randomLayout(pieceSet(o), rng)
    while (signature(wrong) === signature(b)) wrong = randomLayout(pieceSet(o), rng)
    m.act(0, { a: 'guess', layout: wrong })
    expect(m.view(1).seats[0].log[0]).toEqual({ t: 'guess', ok: false })
    m.act(1, { a: 'ray', port: 1 })
    m.act(0, { a: 'guess', layout: wrong })
    expect(m.winner).toBe(1)
    expect(m.view(0).seats[1].layout).toEqual(b)
    expect(a.length).toBe(5)
  })
  it('refuse le sondage quand il est désactivé', () => {
    const { m } = setup()
    expect(m.act(0, { a: 'cell', cell: 3 })).toMatch(/désactivé/)
    expect(m.turn).toBe(0)
  })
  it('se sauvegarde et se restaure', () => {
    const { m } = setup()
    m.act(0, { a: 'ray', port: 4 })
    expect(Match.restore(m.save()).view(0)).toEqual(m.view(0))
  })
})

describe('IA', () => {
  it('ne garde que des hypothèses compatibles avec ses réponses', () => {
    const rng = seeded(3)
    const hidden = randomLayout(pieceSet(FULLSET), rng)
    const m = Match.solo(FULLSET, 'x', hidden)
    for (const p of [0, 5, 12, 20, 31]) m.act(0, { a: 'ray', port: p })
    m.act(0, { a: 'cell', cell: (CELLS / 2) | 0 })
    const res = sample(m.seats[0].log, pieceSet(FULLSET), 1500, 10, rng)
    expect(res.found.length).toBeGreaterThan(0)
    for (const l of res.found) {
      const g = toGrid(l)
      for (const e of m.seats[0].log) {
        if (e.t === 'ray') expect(cast(g, e.port)).toEqual({ exit: e.exit, mask: e.mask })
        if (e.t === 'cell') expect(g[e.cell] >> 3).toBe(e.kind)
      }
    }
  })
  it('gagne une partie complète, rayons seuls', () => {
    const rng = seeded(11)
    const o = { meduse: false, encre: false, assist: true }
    const m = Match.solo(o, 'x', randomLayout(pieceSet(o), rng))
    for (let i = 0; i < 45 && m.phase === 'jeu'; i++) {
      expect(m.act(0, decide({ log: m.seats[0].log, options: o, level: 'expert', lastChance: false }, rng, 0.5))).toBeNull()
    }
    expect(m.winner).toBe(0)
  }, 60000)
})
void [BLUE, YELLOW]
