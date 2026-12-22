<script setup lang="ts">
import { settings, saveSettings } from '../game/session'
import Creature from './Creature.vue'
</script>
<template>
  <fieldset class="opts">
    <legend>Créatures en jeu</legend>
    <label><svg viewBox="-.1 -.1 3.2 2.2"><Creature id="meduse" /></svg>
      <span><b>Méduse</b><small>Transparente : elle dévie le rayon sans le colorer.</small></span>
      <input type="checkbox" role="switch" v-model="settings.meduse" @change="saveSettings"></label>
    <label><svg viewBox="-.1 -.1 2.2 2.2"><Creature id="encre" /></svg>
      <span><b>Encre</b><small>Noire : elle avale le rayon, rien ne ressort.</small></span>
      <input type="checkbox" role="switch" v-model="settings.encre" @change="saveSettings"></label>
    <label><svg viewBox="0 0 24 24" class="loupe"><circle cx="10" cy="10" r="6" /><path d="M15 15l6 6M7.500 10l2 2 3-4" /></svg>
      <span><b>Assistance</b><small>Trace les rayons dans votre hypothèse et signale les contradictions.</small></span>
      <input type="checkbox" role="switch" v-model="settings.assist" @change="saveSettings"></label>
    <label><svg viewBox="0 0 24 24" class="loupe"><rect x="4" y="4" width="16" height="16" rx="3" /><circle cx="12" cy="12" r="2.500" /></svg>
      <span><b>Sondage de case</b><small>Permet aussi de demander la couleur d’une case, à la place d’un rayon.</small></span>
      <input type="checkbox" role="switch" v-model="settings.sonde" @change="saveSettings"></label>
  </fieldset>
</template>
<style scoped>
.opts { border: 0; margin: 0; padding: 0; display: grid; gap: 2px; }
legend { font-weight: 700; margin-bottom: 8px; padding: 0; }
label { display: flex; align-items: center; gap: 14px; background: var(--fond); padding: 12px 14px; cursor: pointer; }
label:first-of-type { border-radius: 16px 16px 0 0; } label:last-of-type { border-radius: 0 0 16px 16px; }
label > svg { width: 44px; height: 36px; flex: none; }
.loupe { fill: none; stroke: var(--soleil); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
span { flex: 1; } small { display: block; color: var(--doux); font-size: 14px; line-height: 1.35; }
input { appearance: none; width: 52px; height: 30px; border-radius: 15px; background: var(--nuit); position: relative; flex: none; margin: 0; cursor: pointer; transition: background .15s; }
input::after { content: ''; position: absolute; left: 4px; top: 4px; width: 22px; height: 22px; border-radius: 50%; background: var(--doux); transition: transform .15s; }
input:checked { background: var(--corail); } input:checked::after { transform: translateX(22px); background: var(--creme); }
</style>
