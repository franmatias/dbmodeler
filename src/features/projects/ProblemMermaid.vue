<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{ source: string }>()
const image = ref('')
const error = ref('')
let configured = false

watch(() => props.source, (source, _, cleanup) => {
  let current = true
  let url = ''
  image.value = ''
  error.value = ''
  const timer = window.setTimeout(async () => {
    try {
      if (!source.trim()) return
      if (source.length > 10_000) {
        error.value = 'El diagrama supera los 10 000 caracteres.'
        return
      }
      const { default: mermaid } = await import('mermaid')
      if (!current) return
      if (!configured) {
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', htmlLabels: false,
          suppressErrorRendering: true, maxTextSize: 10_000 })
        configured = true
      }
      const { svg } = await mermaid.render('problem-mermaid-' + crypto.randomUUID(), source)
      if (!current) return
      url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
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
