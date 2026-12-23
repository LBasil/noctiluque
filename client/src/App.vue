<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { setPlaylist, sting } from './game/jukebox'
import { room, toast, view } from './game/session'
import Motifs from './components/Motifs.vue'
import Rules from './components/Rules.vue'
import Game from './screens/Game.vue'
import Home from './screens/Home.vue'
import Setup from './screens/Setup.vue'

const screen = ref<'accueil' | 'solo' | 'ia' | 'ligne'>('accueil')
const rules = ref(false)
const code = ref('')
// Menu et placement en surface ; en partie, on plonge.
watch(() => { const v = view.value; return v?.phase === 'jeu' ? (v.solo ? 'solo' : 'duel') : v?.phase === 'fin' ? 'fin' : 'menu' }, (now, before) => {
  if (now === 'fin') { if (before) sting(view.value!.winner === view.value!.you || view.value!.winner === 'egalite'); setPlaylist(['surface'], 5) }
  else setPlaylist(now === 'solo' ? ['abysse', 'courant'] : now === 'duel' ? ['courant', 'abysse'] : ['surface'])
}, { immediate: true })
onMounted(() => {
  const c = new URLSearchParams(location.search).get('salon')
  if (c) { code.value = c; screen.value = 'ligne'; try { history.replaceState(null, '', location.pathname) } catch { /* cadre isolé */ } }
})
function go(to: 'solo' | 'ia' | 'ligne' | 'regles') { if (to === 'regles') rules.value = true; else screen.value = to; window.scrollTo(0, 0) }
</script>
<template>
  <Motifs />
  <div v-show="!rules" class="ecran">
    <Game v-if="view" @rules="rules = true" />
    <Setup v-else-if="room || screen !== 'accueil'" :key="room ? 'ligne' : screen" :kind="room ? 'ligne' : (screen as 'solo' | 'ia' | 'ligne')" :code="code" @back="screen = 'accueil'" />
    <Home v-else @go="go" />
  </div>
  <Rules v-if="rules" @close="rules = false" />
  <Transition name="fade"><p v-if="toast" class="toast" role="status">{{ toast }}</p></Transition>
</template>
<style scoped>.ecran { flex: 1; display: flex; flex-direction: column; }</style>
