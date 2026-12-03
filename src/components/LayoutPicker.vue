<script setup lang="ts">
import { ref, useId } from 'vue'
import { GitBranch, Grid3X3, LayoutGrid, Network, Workflow } from 'lucide-vue-next'
import type { LayoutAlgorithm } from '../domain/layout'
defineProps<{ disabled?: boolean }>()
const emit = defineEmits<{ arrange: [algorithm: LayoutAlgorithm] }>()
const dialog = ref<HTMLDialogElement>()
const title = useId()
const choices = [
  { id: 'layered', title: 'Izquierda-derecha', text: 'Sigue las conexiones en capas horizontales. Útil cuando hay cadenas de relaciones.', icon: GitBranch },
  { id: 'pipeline', title: 'Pipeline', text: 'Agrupa las dependencias en etapas. Dentro de cada etapa, los elementos se apilan en columna.', icon: Workflow },
  { id: 'snowflake', title: 'Snowflake', text: 'Sitúa los elementos más conectados en el centro y el resto en anillos.', icon: Network },
  { id: 'compact', title: 'Compacto', text: 'Organiza los elementos en una cuadrícula. Adecuado para un esquema con pocas conexiones.', icon: Grid3X3 },
] as const
function choose(algorithm: LayoutAlgorithm) {
  dialog.value?.close()
  emit('arrange', algorithm)
}
</script>

<template>
  <button type="button" class="button" :disabled="disabled" aria-haspopup="dialog" @click="dialog?.showModal()">
    <LayoutGrid :size="16" /> Organizar
  </button>
  <dialog ref="dialog" class="dialog layout-picker" :aria-labelledby="title"
    @keydown.1.prevent="choose('layered')" @keydown.2.prevent="choose('pipeline')"
    @keydown.3.prevent="choose('snowflake')" @keydown.4.prevent="choose('compact')">
    <h2 :id="title">Elige el algoritmo de organización automática</h2>
    <ul>
      <li v-for="(choice, index) in choices" :key="choice.id">
        <button type="button" class="layout-choice" @click="choose(choice.id)">
          <component :is="choice.icon" :size="18" aria-hidden="true" />
          <span><strong>{{ choice.title }}</strong><small>{{ choice.text }}</small></span>
          <kbd aria-hidden="true">{{ index + 1 }}</kbd>
        </button>
      </li>
    </ul>
    <div class="dialog-actions"><button type="button" class="button" @click="dialog?.close()">Cancelar</button></div>
  </dialog>
</template>
