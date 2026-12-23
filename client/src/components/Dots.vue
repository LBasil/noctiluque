<script setup lang="ts">
import { computed } from 'vue'
import { TINTS } from '../../../shared/src/engine'
/** Couleurs de base qui composent un mélange. */
const props = defineProps<{ mask: number }>()
const parts = computed(() => [1, 2, 4, 8].filter(b => props.mask & b))
</script>
<template>
  <span class="dots" role="img" :aria-label="parts.map(b => TINTS[b].name).join(' + ')"><template v-for="(b, i) in parts" :key="b"><b v-if="i">+</b><i :style="{ background: TINTS[b].hex }" /></template></span>
</template>
<style scoped>
.dots { display: inline-flex; align-items: center; gap: 3px; vertical-align: middle; flex: none; }
.dots i { width: 14px; height: 14px; border-radius: 50%; border: 1.5px solid #0a262c; box-shadow: 0 0 0 1px #fff3d9; flex: none; margin: 0 1px; }
.dots b { font-size: 13px; line-height: 1; }
</style>
