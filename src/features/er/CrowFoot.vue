<script setup lang="ts">
defineProps<{ min: number | null; max: number | 'N' | null }>()
</script>

<template>
  <g class="crow-foot">
    <polyline v-if="max === 'N'" class="crow-many" points="1,-7 13,0 1,7" />
    <line v-else-if="max === 1" class="crow-one" x1="8" x2="8" y1="-7" y2="7" />
    <circle v-if="min === 0" class="crow-optional" cx="21" r="4.5" />
    <line v-else-if="min === 1" class="crow-required" x1="21" x2="21" y1="-7" y2="7" />
  </g>
</template>
