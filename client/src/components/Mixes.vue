<script setup lang="ts">
import { TINTS } from '../../../shared/src/engine'
import Dots from './Dots.vue'
/** `current` met en avant la couleur du rayon consulté. */
defineProps<{ current?: number | null }>()
const GROUPS = [
  { t: 'Deux couleurs', m: [3, 5, 6] },
  { t: 'Avec du blanc, la couleur s’éclaircit', m: [9, 10, 12, 11, 13, 14] },
  { t: 'Rouge, jaune et bleu ensemble', m: [7, 15] },
]
</script>
<template>
  <div class="melanges">
    <section v-for="g in GROUPS" :key="g.t">
      <h3>{{ g.t }}</h3>
      <ul><li v-for="m in g.m" :key="m" :class="{ on: current === m }"><i :style="{ background: TINTS[m].hex }" /><span>{{ TINTS[m].name }}</span><Dots :mask="m" /></li></ul>
    </section>
  </div>
</template>
<style scoped>
.melanges { display: grid; gap: 12px; }
h3 { font-size: 15px; line-height: 1.3; margin-bottom: 4px; }
ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 235px), 1fr)); gap: 2px 14px; }
li { display: flex; align-items: center; gap: 9px; font-weight: 600; padding: 4px 6px; border-radius: 9px; }
li.on { background: var(--soleil); color: var(--encre); }
li > i { width: 24px; height: 24px; border-radius: 7px; border: 1.5px solid #0a262c; flex: none; }
li > span:nth-child(2) { flex: 1; }
</style>
