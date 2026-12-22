<script setup lang="ts">
import { computed } from 'vue'
import type { PieceId } from '../../../shared/src/engine'
import { outline } from '../game/outline'

const props = defineProps<{ id: PieceId; rot?: number; bad?: boolean }>()
const o = computed(() => outline(props.id, props.rot ?? 0))
const SKIN: Record<PieceId, [string, string]> = {
  corail: ['#ee4035', '#8f1710'], soufre: ['#ffc91f', '#a06a00'], lagon: ['#2f7df6', '#0c3a86'],
  nacre: ['#ffffff', '#7f9aa0'], perle: ['#ffffff', '#7f9aa0'], meduse: ['#bfe9ee', '#d9fbff'], encre: ['#10141f', '#4b5570'],
}
</script>

<template>
  <g class="creature" :class="[id, { bad }]">
    <path :d="o.d" :fill="SKIN[id][0]" :stroke="SKIN[id][1]" stroke-width=".07" stroke-linejoin="round" :fill-opacity="id === 'meduse' ? 0.45 : 1" />
    <path v-if="id !== 'nacre' && id !== 'perle'" :d="o.d" :fill="`url(#m-${id})`" />
    <g :transform="`translate(${o.eyes.x} ${o.eyes.y})`">
      <circle cx="-.15" r=".125" fill="#fff" stroke="#0a262c" stroke-width=".035" /><circle cx=".15" r=".125" fill="#fff" stroke="#0a262c" stroke-width=".035" />
      <circle cx="-.13" cy=".02" r=".06" fill="#0a262c" /><circle cx=".17" cy=".02" r=".06" fill="#0a262c" />
    </g>
    <path v-if="bad" :d="o.d" fill="url(#m-bad)" stroke="#ff2d2d" stroke-width=".1" stroke-linejoin="round" />
  </g>
</template>
