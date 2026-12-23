<script setup lang="ts">
import { canRejoin, canResume, rejoin, resumeLocal } from '../game/session'
import MusicButton from '../components/MusicButton.vue'
import Creature from '../components/Creature.vue'
defineEmits<{ go: ['solo' | 'ia' | 'ligne' | 'regles'] }>()
</script>
<template>
  <main class="accueil">
    <MusicButton class="son" />
    <svg class="scene" viewBox="0 0 400 330" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <rect width="400" height="330" fill="#ffc91f" /><circle cx="318" cy="46" r="24" fill="#fff3d9" />
      <path d="M0 78q25-14 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0V330H0z" fill="#3fb6b0" />
      <path d="M0 122q33-14 66 0t67 0 67 0 67 0 67 0 66 0V330H0z" fill="#1b8a8f" />
      <path d="M0 176q40-14 80 0t80 0 80 0 80 0 80 0V330H0z" fill="#0f6d77" />
      <path d="M0 262l38-26 30 20 44-34 26 30 40-14 52 26 46-38 34 28 40-20 50 30V330H0z" fill="#0b5560" />
      <g><path d="M74 70h74l-12 18H88z" fill="#ff6f4e" /><path d="M108 70V38l28 24h-28z" fill="#fff3d9" /><path d="M104 70V46L86 62h18z" fill="#fff3d9" /></g>
      <g fill="none" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
        <path d="M112 90V176" stroke="#fff3d9" /><path d="M112 176H262" stroke="#ff8a6d" /><path d="M262 176V262H400" stroke="#8b45d6" />
      </g>
      <g transform="translate(68 154) scale(44)"><g transform="translate(0 -1)"><Creature id="corail" :rot="1" /></g></g>
      <g transform="translate(240 154) scale(44)"><g><Creature id="lagon" /></g></g>
      <g transform="translate(276 254) scale(26)" opacity=".95"><Creature id="meduse" /></g>
      <g transform="translate(34 262) scale(24)"><Creature id="soufre" /></g>
      <g fill="none" stroke="#bfe9ee" stroke-width="2"><circle cx="196" cy="222" r="5" /><circle cx="208" cy="204" r="3" /><circle cx="352" cy="150" r="4" /><circle cx="30" cy="206" r="4" /></g>
    </svg>
    <div class="menu">
      <h1>Noctiluque</h1>
      <p>Des créatures se cachent dans la fosse. Envoyez des rayons, lisez les reflets, trouvez‑les.</p>
      <button v-if="canRejoin" class="btn clair large" @click="rejoin()">Retrouver ma partie en ligne</button>
      <button v-if="canResume" class="btn clair large" @click="resumeLocal()">Reprendre la partie</button>
      <button class="btn fort large" @click="$emit('go', 'ia')">Affronter l’IA</button>
      <button class="btn large" @click="$emit('go', 'ligne')">Jouer à deux en ligne</button>
      <div class="deux"><button class="btn" @click="$emit('go', 'solo')">Explorer seul</button><button class="btn" @click="$emit('go', 'regles')">Règles</button></div>
    </div>
  </main>
</template>
<style scoped>
.accueil { flex: 1; display: flex; flex-direction: column; }
.scene { width: 100%; height: min(50dvh, 460px); display: block; flex: none; }
.menu { width: 100%; max-width: 480px; margin: 0 auto; padding: 8px 20px calc(24px + env(safe-area-inset-bottom)); display: grid; gap: 10px; }
h1 { font-size: clamp(46px, 14vw, 64px); color: var(--creme); }
p { margin-bottom: 8px; font-size: 17px; }
.accueil { position: relative; } .son { position: absolute; z-index: 2; left: 14px; top: calc(12px + env(safe-area-inset-top)); }
.deux { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
@media (min-width: 900px) {
  .accueil { flex-direction: row; } .scene { width: 58%; height: 100dvh; } .menu { align-content: center; margin: 0 auto; padding: 40px; }
  .scene { position: sticky; top: 0; }
}
@media (max-height: 640px) and (max-width: 899px) { .scene { height: 36dvh; } }
</style>
