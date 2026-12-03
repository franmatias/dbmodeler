<script setup lang="ts">
defineProps<{ id: string }>()
</script>
<template>
  <nav class="model-tabs" aria-label="Vistas del modelo">
    <RouterLink :to="{ name: 'problem', params: { id } }">Enunciado</RouterLink>
    <RouterLink :to="{ name: 'er', params: { id } }">Entidad–relación</RouterLink>
    <RouterLink :to="{ name: 'relational', params: { id } }">Relacional</RouterLink>
    <RouterLink :to="{ name: 'sql', params: { id } }">SQL</RouterLink>
    <RouterLink :to="{ name: 'normalization', params: { id } }">Normalización</RouterLink>
    <RouterLink :to="{ name: 'reverse', params: { id } }">Ingeniería inversa</RouterLink>
  </nav>
</template>
