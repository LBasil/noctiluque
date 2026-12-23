<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  KIND_LABEL, TINTS, cast, cellLabel, isComplete, isValidLayout, layoutIssues, pieceSet, portLabel, randomLayout, toGrid, tracePath,
  type Layout, type LayoutIssue,
} from '../../../shared/src/engine'
import type { LogEntry } from '../../../shared/src/match'
import { act, located, matchId, mode, myTurn, net, questionCount, quit, rematch, room, thinking, view } from '../game/session'
import { load, save } from '../game/storage'
import Board from '../components/Board.vue'
import Dots from '../components/Dots.vue'
import Icon from '../components/Icon.vue'
import MusicButton from '../components/MusicButton.vue'
import Mixes from '../components/Mixes.vue'
defineEmits<{ rules: [] }>()

const v = computed(() => view.value!)
const me = computed(() => v.value.seats[v.value.you])
const foe = computed(() => v.value.seats[v.value.you ? 0 : 1])
const set = computed(() => pieceSet(v.value.options))

type Tab = 'fosse' | 'moi' | 'journal'
const tab = ref<Tab>('fosse')
const mine = ref<Layout>([])
const guess = ref<Layout>([])
const marks = ref<number[]>([])
const tool = ref<'pieces' | 'croix' | 'sonde'>('pieces')
const probing = computed(() => tool.value === 'sonde')
const selPort = ref<number | null>(null)
const selCell = ref<number | null>(null)
const myPort = ref<number | null>(null)
const unseen = ref(false)
const asking = ref<'proposer' | 'quitter' | 'couleurs' | null>(null)
const endHidden = ref(false)

// Le carnet suit la partie, même après un rechargement de la page.
watch(matchId, id => {
  const n = load<{ id: string; mine: Layout; guess: Layout; marks?: number[] } | null>('carnet', null)
  const same = n?.id === id
  mine.value = same ? n!.mine : []; guess.value = same ? n!.guess : []; marks.value = (same && n!.marks) || []
  selPort.value = selCell.value = myPort.value = null
  unseen.value = endHidden.value = false; tool.value = 'pieces'
  asking.value = null; tab.value = 'fosse'
}, { immediate: true })
watch([mine, guess, marks], () => save('carnet', { id: matchId.value, mine: mine.value, guess: guess.value, marks: marks.value }))

// ---- placement
const WHY: Record<LayoutIssue['reason'], string> = {
  bord: 'Une créature dépasse de la grille.', chevauchement: 'Deux créatures se chevauchent.',
  contact: 'Deux créatures se touchent par un côté.', cachee: 'Une créature est hors d’atteinte de tout rayon.',
}
const mineProblem = computed(() => {
  const i = layoutIssues(mine.value)[0]
  return i ? WHY[i.reason] : isComplete(mine.value, set.value) ? '' : 'Glissez toutes vos créatures dans la grille.'
})
const place = () => act({ a: 'place', layout: mine.value })

// ---- jeu
const known = computed(() => {
  const m = new Map<number, Extract<LogEntry, { t: 'ray' }>>()
  for (const e of me.value.log) if (e.t === 'ray') { m.set(e.port, e); if (e.exit !== null) m.set(e.exit, e) }
  return m
})
const probed = computed(() => new Map(me.value.log.flatMap(e => (e.t === 'cell' ? [[e.cell, e.kind] as const] : []))))
const full = computed(() => isComplete(guess.value, set.value))
const ready = computed(() => isValidLayout(guess.value, set.value))
const guessGrid = computed(() => toGrid(guess.value))

/** Réponses que l'hypothèse complète ne reproduit pas. */
const conflicts = computed(() => {
  const ports: number[] = [], cells: number[] = []
  let bad = 0, total = 0
  if (v.value.options.assist && full.value && v.value.phase === 'jeu') for (const e of me.value.log) {
    if (e.t === 'ray') {
      total++
      const r = cast(guessGrid.value, e.port)
      if (r.exit !== e.exit || r.mask !== e.mask) { bad++; ports.push(e.port); if (e.exit !== null) ports.push(e.exit) }
    } else if (e.t === 'cell') { total++; if (guessGrid.value[e.cell] >> 3 !== e.kind) { bad++; cells.push(e.cell) } }
  }
  return { ports, cells, bad, total }
})
/** Sans Méduse, un rayon limpide n'a rien touché : toute sa ligne est vide. */
const sureEmpty = computed(() => {
  const s = new Set<number>()
  if (v.value.options.assist && v.value.phase === 'jeu') for (const e of me.value.log) {
    if (e.t === 'cell' && e.kind === 0) s.add(e.cell)
    if (e.t !== 'ray' || e.exit === null || e.mask || v.value.options.meduse) continue
    const i = e.port % 9, vertical = Math.floor(e.port / 9) % 2 === 0
    for (let k = 0; k < 9; k++) s.add(vertical ? k * 9 + i : i * 9 + k)
  }
  return [...s]
})
const over = computed(() => v.value.phase === 'fin')
const shownLayout = computed(() => (over.value && foe.value.layout ? foe.value.layout : guess.value))
const path = computed(() => {
  if (selPort.value === null) return null
  if (over.value && foe.value.layout) return tracePath(toGrid(foe.value.layout), selPort.value)
  return v.value.options.assist && guess.value.length ? tracePath(guessGrid.value, selPort.value) : null
})
const myPath = computed(() => (myPort.value !== null && me.value.layout ? tracePath(toGrid(me.value.layout), myPort.value) : null))

function pickPort(p: number) {
  selCell.value = null
  // Un second appui sur le même port envoie le rayon.
  if (selPort.value === p && canFire.value) return fire()
  selPort.value = selPort.value === p ? null : p
}
function pickCell(c: number) { selPort.value = null; selCell.value = selCell.value === c ? null : c }
const canAsk = computed(() => myTurn.value && !v.value.lastChance)
const canFire = computed(() => canAsk.value && selPort.value !== null && !known.value.has(selPort.value))
const canProbe = computed(() => canAsk.value && selCell.value !== null && !probed.value.has(selCell.value))
const fire = () => act({ a: 'ray', port: selPort.value! })
const probe = () => act({ a: 'cell', cell: selCell.value! })
function propose() { asking.value = null; act({ a: 'guess', layout: guess.value }) }

function describe(e: LogEntry): string {
  if (e.t === 'guess') return e.ok ? 'Solution trouvée' : 'Proposition fausse'
  if (e.t === 'cell') return `Case ${cellLabel(e.cell)} : ${KIND_LABEL[e.kind].name}`
  if (e.exit === null) return `${portLabel(e.port)} : rayon absorbé`
  return e.exit === e.port ? `${portLabel(e.port)} : revient, ${TINTS[e.mask].name}` : `${portLabel(e.port)} → ${portLabel(e.exit)}, ${TINTS[e.mask].name}`
}
const swatch = (e: LogEntry) => (e.t === 'ray' ? (e.exit === null ? '#10141f' : TINTS[e.mask].hex) : e.t === 'cell' ? KIND_LABEL[e.kind].hex : e.ok ? '#2fae5d' : '#ee4035')

// Réponse du serveur à ma question : on garde la sélection pour la montrer.
const flash = ref('')
watch(() => me.value.log.length, (n, o) => { if (n > (o ?? 0)) flash.value = describe(me.value.log[n - 1]) })
watch([selPort, selCell, probing], () => (flash.value = ''))
watch(() => foe.value.log.length, (n, o) => {
  if (n <= (o ?? 0)) return
  const e = foe.value.log[n - 1]
  myPort.value = e.t === 'ray' ? e.port : null
  if (tab.value !== 'moi') unseen.value = true
})
function openTab(t: Tab) { tab.value = t; if (t === 'moi') unseen.value = false }

const foeLocated = computed(() => {
  const n = foe.value.located, total = set.value.length
  if (mode.value === 'ligne') return `${foe.value.name} a posé ${n} créature${n > 1 ? 's' : ''} sur ${total} dans son hypothèse`
  return n ? `${foe.value.name} pense avoir situé ${n} créature${n > 1 ? 's' : ''} sur ${total}` : `${foe.value.name} n’a encore situé aucune créature`
})
const lastFoe = computed(() => foe.value.log.at(-1))
const status = computed(() => {
  if (v.value.phase === 'placement') return me.value.ready ? `${foe.value.name} place ses créatures…` : 'Cachez vos créatures'
  if (over.value) return 'Partie terminée'
  if (v.value.lastChance) return myTurn.value ? `${foe.value.name} a trouvé. Dernière proposition !` : `Vous avez trouvé. ${foe.value.name} tente sa dernière chance…`
  if (v.value.solo) return `${questionCount(v.value)} question${questionCount(v.value) > 1 ? 's' : ''} posée${questionCount(v.value) > 1 ? 's' : ''}`
  return myTurn.value ? 'À vous de jouer' : thinking.value ? `${foe.value.name} réfléchit…` : `Au tour de ${foe.value.name}`
})
/** Couleur du rayon affiché : celui du port choisi, sinon la dernière réponse. */
const hintMask = computed(() => {
  if (selPort.value !== null) return known.value.get(selPort.value)?.mask ?? 0
  const e = me.value.log.at(-1)
  return flash.value && e?.t === 'ray' ? e.mask : 0
})
const mixed = (mask: number) => (mask & (mask - 1)) !== 0
watch(() => (over.value ? 0 : guess.value.length), n => { located.value = n }, { immediate: true })
const hint = computed(() => {
  if (flash.value) return flash.value
  if (selPort.value !== null) {
    const e = known.value.get(selPort.value)
    if (e) return describe(e)
    return `Port ${portLabel(selPort.value)}`
  }
  if (selCell.value !== null) return probed.value.has(selCell.value) ? describe({ t: 'cell', cell: selCell.value, kind: probed.value.get(selCell.value)! }) : `Case ${cellLabel(selCell.value)}`
  if (conflicts.value.total) return conflicts.value.bad ? `${conflicts.value.bad} réponse${conflicts.value.bad > 1 ? 's' : ''} sur ${conflicts.value.total} ne colle${conflicts.value.bad > 1 ? 'nt' : ''} pas` : `Votre hypothèse colle aux ${conflicts.value.total} réponses`
  return probing.value ? 'Choisissez une case' : canAsk.value ? 'Touchez un port du bord' : 'Préparez votre hypothèse'
})

const result = computed(() => {
  const w = v.value.winner, won = w === v.value.you, r = v.value.reason, other = foe.value.name
  if (v.value.solo) return won ? { t: 'Trouvé !', p: `Fosse éclairée en ${questionCount(v.value)} questions${me.value.attempts < 2 ? ' et une erreur' : ''}.` } : { t: 'Remontée…', p: r === 'erreurs' ? 'Deux propositions fausses. Voici ce qui se cachait dans la fosse.' : 'Voici ce qui se cachait dans la fosse.' }
  if (w === 'egalite') return { t: 'Égalité', p: 'Vous avez tous les deux trouvé.' }
  const why = {
    trouve: won ? `Vous avez trouvé avant ${other}.` : `${other} a trouvé vos créatures.`,
    erreurs: won ? `${other} s’est trompé deux fois.` : 'Vous vous êtes trompé deux fois.',
    abandon: won ? `${other} a quitté la partie.` : 'Vous avez abandonné.',
    absence: won ? `${other} est absent depuis trop longtemps.` : 'Vous avez été absent trop longtemps.', egalite: '',
  }[r!]
  return { t: won ? 'Victoire !' : 'Défaite', p: why }
})
const foeGone = computed(() => mode.value === 'ligne' && room.value && !room.value.players[v.value.you ? 0 : 1]?.online)
const foeLeft = computed(() => mode.value === 'ligne' && room.value && !room.value.players[v.value.you ? 0 : 1])
function leave() {
  // Une partie locale se reprend plus tard ; en ligne, partir vaut abandon.
  if (mode.value === 'ligne' && !over.value) asking.value = 'quitter'
  else quit()
}
</script>

<template>
  <main class="jeu" :class="['vue-' + tab, { solo: v.solo, pose: v.phase === 'placement' }]">
    <header class="tete">
      <button class="rond" aria-label="Quitter la partie" @click="leave"><Icon n="retour" /></button>
      <p class="etat" role="status" :class="{ toi: myTurn }">{{ status }}</p>
      <MusicButton :class="{ large: v.phase !== 'placement' }" />
      <button v-if="v.phase !== 'placement'" class="rond" aria-label="Mélanges de couleurs" @click="asking = 'couleurs'"><Icon n="couleurs" /></button>
      <button class="rond" aria-label="Règles" @click="$emit('rules')"><Icon n="aide" /></button>
    </header>
    <p v-if="net === 'coupe' && mode === 'ligne'" class="alerte" role="alert">Connexion perdue, reprise en cours…</p>
    <p v-else-if="foeGone && !over" class="alerte">{{ foe.name }} est déconnecté. Sa place est gardée 5 minutes.</p>

    <section v-if="v.phase === 'placement'" class="zone">
      <template v-if="!me.ready">
        <Board label="Votre fosse" editable :set="set" :layout="mine" @update:layout="mine = $event" />
        <p class="info">{{ mineProblem || 'Tout est en place.' }}</p>
        <div class="rang"><button class="btn" @click="mine = randomLayout(set)">Au hasard</button><button class="btn fort" :disabled="!!mineProblem" @click="place">C’est prêt</button></div>
      </template>
      <template v-else>
        <Board label="Votre fosse" :layout="me.layout ?? []" />
        <button class="btn" @click="act({ a: 'unplace' })">Modifier</button>
      </template>
    </section>

    <template v-else>
      <nav class="onglets" role="tablist">
        <button role="tab" :aria-selected="tab === 'fosse'" @click="openTab('fosse')">{{ v.solo ? 'La fosse' : 'Fosse adverse' }}</button>
        <button v-if="!v.solo" role="tab" :aria-selected="tab === 'moi'" @click="openTab('moi')">Ma fosse<i v-if="unseen" aria-label="nouveau" /></button>
        <button role="tab" :aria-selected="tab === 'journal'" @click="openTab('journal')">Journal</button>
        <MusicButton class="son" />
      </nav>

      <div class="cols">
        <section class="zone fosse">
          <h2 class="grand">{{ v.solo ? 'La fosse' : `Fosse de ${foe.name}` }}</h2>
          <Board :label="`Fosse de ${foe.name}`" :editable="!over" :probing="probing && !over" :crossing="tool === 'croix' && !over" :marks="over ? [] : marks" :sure-empty="sureEmpty" @update:marks="marks = $event" :set="over ? undefined : set" :layout="shownLayout" :log="me.log"
            ports-active :ports-invite="canAsk && !probing" :sel-port="selPort" :sel-cell="selCell" :path="path" :wrong-ports="conflicts.ports" :wrong-cells="conflicts.cells"
            @update:layout="guess = $event" @port="pickPort" @cell="pickCell" />
          <div v-if="!over" class="barre">
            <div class="outils" role="group" aria-label="Outil">
              <button :aria-pressed="tool === 'pieces'" @click="tool = 'pieces'; selCell = null">Pièces</button><button :aria-pressed="tool === 'croix'" @click="tool = 'croix'; selCell = null">Croix</button><button v-if="v.options.sonde" :aria-pressed="probing" @click="tool = 'sonde'; selPort = null">Sonder</button>
            </div>
            <p class="info" aria-live="polite">{{ hint }} <Dots v-if="mixed(hintMask)" :mask="hintMask" /></p>
          </div>
          <div v-if="!over" class="rang">
            <button v-if="v.lastChance && myTurn" class="btn" @click="act({ a: 'pass' })">Renoncer</button>
            <button v-else-if="selCell !== null" class="btn clair" :disabled="!canProbe" @click="probe">Sonder {{ cellLabel(selCell) }}</button>
            <button v-else class="btn clair" :disabled="!canFire" @click="fire">{{ selPort === null ? 'Envoyer le rayon' : `Rayon depuis ${portLabel(selPort)}` }}</button>
            <button class="btn fort" :disabled="!ready || !myTurn" @click="asking = 'proposer'">Proposer</button>
          </div>
          <div v-else class="rang"><p class="info">Touchez un port pour voir le vrai trajet.</p><button class="btn fort" @click="endHidden = false">Résultat</button></div>
        </section>

        <aside>
          <section v-if="!v.solo" class="zone moi">
            <h2 class="grand">Ma fosse</h2>
            <Board label="Ma fosse" :layout="me.layout ?? []" :log="foe.log" :path="myPath" ports-active @port="myPort = myPort === $event ? null : $event" />
            <div class="estime" role="status">
              <p>{{ foeLocated }}</p>
              <span aria-hidden="true"><i v-for="n in set.length" :key="n" :class="{ on: n <= foe.located }" /></span>
            </div>
            <p class="info">{{ lastFoe ? `Dernier coup adverse : ${describe(lastFoe)}` : 'L’adversaire n’a encore rien demandé.' }}</p>
          </section>
          <section class="zone journal">
            <h2 class="grand">Journal</h2>
            <p v-if="!me.log.length" class="doux">Vos questions et leurs réponses s’afficheront ici.</p>
            <ol><li v-for="(e, i) in me.log" :key="i"><i :style="{ background: swatch(e) }" />{{ describe(e) }}<Dots v-if="e.t === 'ray' && mixed(e.mask)" :mask="e.mask" /></li></ol>
          </section>
        </aside>
      </div>
    </template>

    <div v-if="asking" class="voile" @click.self="asking = null" @keydown.esc="asking = null">
      <div class="feuille" role="dialog" aria-modal="true">
        <template v-if="asking === 'proposer'"><h2>Proposer cette solution ?</h2>
          <p>{{ v.lastChance ? 'C’est votre dernière chance.' : me.attempts > 1 ? 'Une erreur vous coûte votre tour. La seconde fait perdre la partie.' : 'Attention : une nouvelle erreur fait perdre la partie.' }}</p>
          <p v-if="conflicts.bad"><b>Elle contredit {{ conflicts.bad }} réponse{{ conflicts.bad > 1 ? 's' : '' }} déjà reçue{{ conflicts.bad > 1 ? 's' : '' }}.</b></p>
          <button class="btn fort" @click="propose">Proposer</button><button class="btn" @click="asking = null">Vérifier encore</button></template>
        <template v-else-if="asking === 'couleurs'"><h2>Mélanges de couleurs</h2>
          <Mixes :current="hintMask" />
          <p>Limpide : aucune couleur touchée. L’ordre et le nombre de passages ne comptent pas.</p>
          <button class="btn fort" @click="asking = null">Fermer</button></template>
        <template v-else><h2>Quitter la partie ?</h2><p>{{ foe.name }} gagnera par abandon.</p>
          <button class="btn fort" @click="quit">Quitter</button><button class="btn" @click="asking = null">Rester</button></template>
      </div>
    </div>

    <div v-if="over && !endHidden" class="voile">
      <div class="feuille" role="dialog" aria-modal="true"><h2>{{ result.t }}</h2><p>{{ result.p }}</p>
        <button v-if="!foeLeft" class="btn fort" :disabled="mode === 'ligne' && room?.rematch[v.you]" @click="rematch">{{ mode !== 'ligne' ? (v.solo ? 'Nouvelle fosse' : 'Revanche') : room?.rematch[v.you] ? `En attente de ${foe.name}…` : room?.rematch[v.you ? 0 : 1] ? 'Accepter la revanche' : 'Revanche' }}</button>
        <button class="btn" @click="endHidden = true; tab = 'fosse'">Voir la fosse</button><button class="btn" @click="quit">Menu</button></div>
    </div>
  </main>
</template>

<style scoped>
.jeu { flex: 1; width: 100%; max-width: 1180px; margin: 0 auto; padding: calc(8px + env(safe-area-inset-top)) 8px calc(12px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 8px; --plateau: min(100%, calc(100dvh - 300px)); }
.etat { flex: 1; text-align: center; font-weight: 700; font-size: 18px; line-height: 1.2; }
.etat.toi { color: var(--soleil); }
.alerte { background: var(--soleil); color: var(--encre); border-radius: 10px; padding: 6px 12px; text-align: center; font-weight: 600; font-size: 14px; }
.zone { display: grid; gap: 8px; align-content: start; }
.pose .zone { width: 100%; max-width: 560px; margin: 0 auto; }
.info { text-align: center; font-weight: 600; line-height: 1.25; flex: 1; }
.rang { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; align-items: center; }
.barre { display: flex; align-items: center; gap: 10px; min-height: 44px; }
.outils { display: flex; background: var(--nuit); border-radius: 12px; padding: 3px; flex: none; }
.outils button { min-height: 40px; padding: 0 12px; border-radius: 9px; font-weight: 700; font-size: 15px; }
.outils [aria-pressed=true] { background: var(--creme); color: var(--encre); }
.onglets { display: flex; gap: 4px; }
.onglets button[role=tab] { flex: 1; min-height: 44px; font-weight: 700; font-size: 15px; border-radius: 12px; position: relative; color: var(--doux); }
.onglets [aria-selected=true] { background: var(--fond); color: var(--creme); }
.onglets i { position: absolute; width: 9px; height: 9px; border-radius: 50%; background: var(--corail); margin-left: 5px; top: 12px; }
.estime { background: var(--fond); border-radius: 14px; padding: 10px 14px; display: grid; gap: 7px; justify-items: center; text-align: center; font-weight: 700; line-height: 1.25; }
.estime p { text-wrap: balance; }
.estime span { display: flex; gap: 6px; } .estime i { width: 26px; height: 9px; border-radius: 5px; background: var(--nuit); } .estime i.on { background: var(--corail); }
.onglets .son { background: none; }
.grand { display: none; }
.journal { padding: 8px; } ol { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 8px 14px; }
li { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 15px; } li > i { width: 18px; height: 18px; border-radius: 6px; border: 1.5px solid var(--creme); flex: none; }
@media (max-width: 899px) {
  .tete .large { display: none; }
  .zone.fosse, .zone.moi, .zone.journal { display: none; }
  .vue-fosse .zone.fosse, .vue-moi .zone.moi, .vue-journal .zone.journal { display: grid; }
}
@media (min-width: 900px) {
  .jeu { padding-inline: 24px; --plateau: min(100%, calc(100dvh - 310px)); }
  .onglets { display: none; } .grand { display: block; font-size: 24px; }
  .cols { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 40px; } .solo .cols { grid-template-columns: minmax(0, 1.8fr) minmax(0, 1fr); }
  aside { display: grid; gap: 20px; align-content: start; } .journal { padding: 0; }
  .moi { --plateau: min(100%, 360px); }
}
</style>
