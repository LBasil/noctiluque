<script setup lang="ts">
import { computed } from 'vue'
import { musicOn, playing, toggleMusic } from '../game/jukebox'
const on = computed(() => musicOn.value && playing.value)
</script>
<template>
  <button type="button" class="rond" :aria-pressed="on" :aria-label="on ? 'Couper la musique' : 'Mettre la musique'" @click="toggleMusic">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l10-2v12" /><circle cx="6.500" cy="18" r="2.500" /><circle cx="16.500" cy="16" r="2.500" /><path v-if="!on" d="M3 3l18 18" stroke="#ff6f4e" /></svg>
  </button>
</template>
