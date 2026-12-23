<script setup lang="ts">
import { musicOn } from '../game/jukebox'
</script>
<template>
  <button type="button" class="rond" :aria-pressed="musicOn" :aria-label="musicOn ? 'Couper la musique' : 'Mettre la musique'" @click="musicOn = !musicOn">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l10-2v12" /><circle cx="6.500" cy="18" r="2.500" /><circle cx="16.500" cy="16" r="2.500" /><path v-if="!musicOn" d="M3 3l18 18" stroke="#ff6f4e" /></svg>
  </button>
</template>
