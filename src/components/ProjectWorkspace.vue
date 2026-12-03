<script setup lang="ts">
defineProps<{ loading: boolean; error: string }>()
</script>
<template>
  <div class="project-scroll">
    <p v-if="loading" role="status">Abriendo proyecto…</p>
    <p v-if="error" class="alert" role="alert">{{ error }}</p>
    <slot />
  </div>
</template>
