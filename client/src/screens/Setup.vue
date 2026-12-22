<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Level } from '../../../shared/src/ai'
import {
  LEVEL_NAME, best, cancelOnline, createRoom, joinRoom, net, netError, onlineAvailable, recordKey, room, saveSettings, say, settings, startAi, startSolo,
} from '../game/session'
import Icon from '../components/Icon.vue'
import Options from '../components/Options.vue'

const props = defineProps<{ kind: 'solo' | 'ia' | 'ligne'; code?: string }>()
defineEmits<{ back: [] }>()
const TITLE = { solo: 'Explorer seul', ia: 'Affronter l’IA', ligne: 'Jouer en ligne' }
const LEVELS: { id: Level; text: string }[] = [
  { id: 'facile', text: 'Tire un peu au hasard.' }, { id: 'normal', text: 'Raisonne, sans être parfaite.' }, { id: 'expert', text: 'Choisit la question la plus utile.' },
]
const code = ref((props.code ?? '').toUpperCase().slice(0, 4))
const record = computed(() => best.value[recordKey(settings)])
const waiting = computed(() => room.value && !room.value.view)
const link = computed(() => `${location.origin}${location.pathname}?salon=${room.value?.code ?? ''}`)
async function share() {
  const text = `Rejoins-moi sur Noctiluque, salon ${room.value!.code}`
  if (navigator.share) { try { await navigator.share({ title: 'Noctiluque', text, url: link.value }); return } catch (e) { if ((e as Error).name === 'AbortError') return } }
  try { await navigator.clipboard.writeText(link.value); say('Lien copié') } catch { say('Copie impossible : dictez le code.') }
}
</script>
<template>
  <main class="page">
    <header class="tete"><button class="rond" aria-label="Retour" @click="room || net !== 'off' ? cancelOnline() : $emit('back')"><Icon n="retour" /></button><h1>{{ TITLE[kind] }}</h1></header>

    <template v-if="kind === 'ligne' && !onlineAvailable">
      <p>Le duel en ligne a besoin du serveur de jeu : il est disponible sur la version hébergée. Ici, vous pouvez affronter l’IA ou explorer seul.</p>
    </template>

    <template v-else-if="kind === 'ligne' && waiting">
      <p>Donnez ce code à l’autre joueur, ou envoyez-lui le lien. La partie démarre dès son arrivée.</p>
      <p class="code" :aria-label="`Code ${room!.code}`">{{ room!.code }}</p>
      <button class="btn fort large" @click="share">Envoyer le lien</button>
      <p class="doux centre" role="status">En attente d’un adversaire…</p>
    </template>

    <template v-else-if="kind === 'ligne' && net === 'connexion'">
      <p role="status"><b>Connexion au serveur…</b></p><p class="doux">S’il dormait, il lui faut environ une minute pour se réveiller.</p>
      <button class="btn large" @click="cancelOnline">Annuler</button>
    </template>

    <template v-else>
      <label v-if="kind === 'ligne'" class="champ">Votre nom<input v-model="settings.name" maxlength="16" autocomplete="nickname" placeholder="Plongeur" @change="saveSettings"></label>
      <p v-if="netError && kind === 'ligne'" class="erreur" role="alert">{{ netError }}</p>

      <form v-if="kind === 'ligne'" class="rejoindre" @submit.prevent="code.length === 4 && joinRoom(code)">
        <label class="champ">Code du salon<input v-model="code" maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABCD" @input="code = code.toUpperCase().replace(/[^A-Z]/g, '')"></label>
        <button class="btn" :class="{ fort: code.length === 4 }" :disabled="code.length !== 4">Rejoindre</button>
      </form>

      <fieldset v-if="kind === 'ia'" class="niveaux"><legend>Adversaire</legend>
        <label v-for="l in LEVELS" :key="l.id" :class="{ on: settings.level === l.id }">
          <input type="radio" name="niveau" :value="l.id" v-model="settings.level" @change="saveSettings">
          <b>{{ LEVEL_NAME[l.id] }}</b><small>{{ l.text }}</small></label>
      </fieldset>

      <Options />
      <p v-if="kind === 'solo' && record" class="doux">Votre record avec ces créatures : {{ record }} questions.</p>

      <button v-if="kind === 'ia'" class="btn fort large" @click="startAi">Placer mes créatures</button>
      <button v-else-if="kind === 'ligne'" class="btn large" :class="{ fort: code.length !== 4 }" @click="createRoom">Créer un salon</button>
      <template v-else>
        <button class="btn fort large" @click="startSolo(false)">Plonger au hasard</button>
        <button class="btn large" @click="startSolo(true)">Fosse du jour, la même pour tous</button>
      </template>
    </template>
  </main>
</template>
<style scoped>
.code { font: 400 clamp(64px, 22vw, 96px)/1 var(--titre); text-align: center; letter-spacing: .06em; color: var(--soleil); padding: 20px 0; }
.centre { text-align: center; }
.erreur { background: var(--creme); color: #8f1710; padding: 12px 16px; border-radius: 12px; font-weight: 600; }
.rejoindre { display: grid; grid-template-columns: 1fr auto; gap: 10px; align-items: end; }
.rejoindre input { font-weight: 700; letter-spacing: .2em; }
.niveaux { border: 0; padding: 0; margin: 0; display: grid; gap: 8px; } legend { font-weight: 700; margin-bottom: 8px; padding: 0; }
.niveaux label { position: relative; background: var(--fond); border-radius: 14px; padding: 12px 16px; display: grid; cursor: pointer; border: 3px solid transparent; }
.niveaux label.on { background: var(--creme); color: var(--encre); }
.niveaux label:has(:focus-visible) { border-color: var(--soleil); }
.niveaux input { position: absolute; opacity: 0; } small { font-size: 14px; opacity: .85; }
</style>
