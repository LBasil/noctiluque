<script setup lang="ts">
import { TINTS, toGrid, tracePath, type Layout } from '../../../shared/src/engine'
import Board from './Board.vue'
import Icon from './Icon.vue'
defineEmits<{ close: [] }>()
const demo: Layout = [{ id: 'perle', x: 1, y: 5, rot: 0 }, { id: 'corail', x: 5, y: 5, rot: 0 }, { id: 'lagon', x: 4, y: 1, rot: 0 }]
const path = tracePath(toGrid(demo), 2)
const log = [{ t: 'ray' as const, port: 2, exit: path.result.exit, mask: path.result.mask }]
const mixes = [3, 5, 6, 7, 9, 10, 12, 11, 13, 14, 15]
const parts = (m: number) => [1, 2, 4, 8].filter(b => m & b)
</script>
<template>
  <div class="page regles">
    <header class="tete"><button class="rond" aria-label="Fermer les règles" @click="$emit('close')"><Icon n="retour" /></button><h1>Comment jouer</h1></header>
    <p><b>Le but :</b> trouver où se cachent les créatures adverses, et dans quel sens, avant que l’autre ne trouve les vôtres.</p>
    <Board label="Exemple de rayon" :layout="demo" :log="log" :path="path" />
    <section><h2>À votre tour, une seule action</h2>
      <p><b>Envoyer un rayon</b> depuis un port du bord. Vous apprenez par où il ressort et de quelle couleur.</p>
      <p><b>Sonder une case</b>, si l’option est activée. Vous apprenez la couleur de la créature qui s’y trouve, même si elle n’en occupe que la moitié.</p>
      <p><b>Proposer une solution</b> avec toutes les créatures. Vous avez droit à une erreur ; la seconde fait perdre la partie.</p>
    </section>
    <section><h2>Prendre des notes</h2>
      <p>L’outil <b>Croix</b> coche les cases que vous pensez vides : touchez-en une, ou glissez pour en cocher plusieurs. Avec l’assistance, les cases vides à coup sûr se cochent seules.</p>
    </section>
    <section><h2>Le trajet du rayon</h2>
      <p>Sur une face en biais, il tourne à angle droit. Sur une face droite, il repart d’où il vient : le port affiche ↩.</p>
      <p>Chaque trajet marche dans les deux sens : un port de sortie n’a pas besoin d’être essayé.</p>
    </section>
    <section><h2>Les couleurs se mélangent</h2>
      <p>Toucher deux fois la même couleur ne change rien, et l’ordre ne compte pas. Un rayon limpide n’a touché aucune couleur.</p>
      <ul class="mel"><li v-for="m in mixes" :key="m"><i v-for="b in parts(m)" :key="b" :style="{ background: TINTS[b].hex }" /><span>→</span><i class="gros" :style="{ background: TINTS[m].hex }" />{{ TINTS[m].name }}</li></ul>
    </section>
    <section><h2>Placer ses créatures</h2>
      <p>Elles restent dans la grille, ne se chevauchent pas et ne se collent pas par un côté. Un contact par un coin est permis. Chacune doit pouvoir être touchée par au moins un rayon.</p>
    </section>
    <section><h2>Les deux créatures en option</h2>
      <p><b>La Méduse</b> dévie le rayon sans le teinter. <b>L’Encre</b> l’absorbe : le port affiche ✕ et rien ne ressort.</p>
    </section>
    <section><h2>Fin de partie</h2>
      <p>Si le premier joueur trouve, le second a une dernière proposition pour arracher l’égalité. Quand aucune question ne pourrait départager deux dispositions, les deux sont acceptées.</p>
    </section>
    <button class="btn fort large" @click="$emit('close')">J’ai compris</button>
  </div>
</template>
<style scoped>
section { display: grid; gap: 8px; } h2 { font-size: 23px; color: var(--soleil); }
.mel { list-style: none; margin: 4px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 10px; }
.mel li { display: flex; align-items: center; gap: 5px; font-weight: 600; }
i { width: 16px; height: 16px; border-radius: 50%; } i.gros { width: 24px; height: 24px; border-radius: 8px; margin-right: 3px; }
</style>
