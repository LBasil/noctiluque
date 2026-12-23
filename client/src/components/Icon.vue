<script setup lang="ts">
defineProps<{ n: 'retour' | 'aide' | 'couleurs' | 'fermer' }>()
</script>
<template>
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path v-if="n === 'retour'" d="M15 5l-7 7 7 7" />
    <template v-else-if="n === 'aide'"><path d="M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.200-1.500 2.400" /><path d="M12 18v.01" /></template>
    <template v-else-if="n === 'couleurs'"><circle cx="12" cy="8.500" r="5" fill="#ee4035" stroke="#fff3d9" stroke-width="1.5" /><circle cx="8" cy="15" r="5" fill="#ffc91f" stroke="#fff3d9" stroke-width="1.5" /><circle cx="16" cy="15" r="5" fill="#2f7df6" stroke="#fff3d9" stroke-width="1.5" /></template>
    <path v-else d="M6 6l12 12M18 6L6 18" />
  </svg>
</template>
