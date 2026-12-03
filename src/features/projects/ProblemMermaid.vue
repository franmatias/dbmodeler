<script setup lang="ts">
import { ref, watch } from 'vue'
import { renderProblemMermaid } from './problemMermaid'

const props = defineProps<{ source: string }>()
const image = ref('')
const error = ref('')

watch(() => props.source, (source, _, cleanup) => {
  let current = true
  let url = ''
  image.value = ''
  error.value = ''
  const timer = window.setTimeout(async () => {
    try {
      if (!source.trim()) return
      const svg = await renderProblemMermaid(source)
      if (!current) return
      url = URL.createObjectURL(svg)
      image.value = url
    } catch { if (current) error.value = 'No se pudo representar el diagrama. Revisa la sintaxis Mermaid.' }
  }, 350)
  cleanup(() => {
    current = false
    window.clearTimeout(timer)
    if (url) URL.revokeObjectURL(url)
  })
}, { immediate: true })
</script>

<template>
  <div class="problem-mermaid">
    <img v-if="image" :src="image" alt="Diagrama Mermaid del enunciado" />
    <p v-else-if="error" class="alert" role="status">{{ error }}</p>
    <p v-else class="muted" role="status">Preparando el diagrama…</p>
  </div>
</template>
