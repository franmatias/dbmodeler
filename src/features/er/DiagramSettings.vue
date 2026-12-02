<script setup lang="ts">
import { ref } from 'vue'
import { Settings2 } from 'lucide-vue-next'
import type { DiagramAppearance } from '../../domain/model/project'

const props = defineProps<{ appearance?: DiagramAppearance }>()
const emit = defineEmits<{ apply: [value?: DiagramAppearance] }>()
const dialog = ref<HTMLDialogElement>()
const draft = ref<DiagramAppearance>({})
const defaults = ref({ background: '#f6f8fa', stroke: '#577081' })

function open() {
  const style = getComputedStyle(document.documentElement)
  defaults.value = { background: style.getPropertyValue('--canvas').trim(), stroke: style.getPropertyValue('--line').trim() }
  draft.value = { ...props.appearance }
  dialog.value?.showModal()
}

function apply() {
  const value = draft.value
  emit('apply', Object.values(value).some((item) => item !== undefined) ? { ...value } : undefined)
  dialog.value?.close()
}
</script>

<template>
  <button type="button" class="button settings-trigger" aria-haspopup="dialog" aria-label="Ajustes del diagrama" @click="open">
    <Settings2 :size="17" /><span>Ajustes</span>
  </button>
  <dialog ref="dialog" class="dialog" aria-labelledby="diagram-settings-title">
    <form @submit.prevent="apply">
      <h2 id="diagram-settings-title">Ajustes del diagrama</h2>
      <div class="diagram-settings-fields">
        <div v-for="color in (['background', 'stroke'] as const)" :key="color" class="color-setting">
          <label class="field">{{ color === 'background' ? 'Color de fondo' : 'Color de trazo' }}
            <input type="color" :value="draft[color] ?? defaults[color]" @change="draft[color] = ($event.target as HTMLInputElement).value" />
          </label>
          <button type="button" class="button small" :disabled="!draft[color]"
            :aria-label="color === 'background' ? 'Usar fondo del tema' : 'Usar trazo del tema'" @click="delete draft[color]">Usar tema</button>
        </div>
        <label class="field">Cuadrícula
          <select :value="draft.grid ?? 'dots'" @change="draft.grid = ($event.target as HTMLSelectElement).value as DiagramAppearance['grid']">
            <option value="dots">Puntos</option><option value="lines">Líneas</option><option value="none">Oculta</option>
          </select>
        </label>
        <label class="field">Grosor del trazo
          <select :value="draft.weight ?? 'normal'" @change="draft.weight = ($event.target as HTMLSelectElement).value as DiagramAppearance['weight']">
            <option value="fine">Fino</option><option value="normal">Normal</option><option value="bold">Grueso</option>
          </select>
        </label>
        <label class="field">Bordes de entidades
          <select :value="draft.shape ?? 'classic'" @change="draft.shape = ($event.target as HTMLSelectElement).value as DiagramAppearance['shape']">
            <option value="classic">Clásicos</option><option value="rounded">Redondeados</option>
          </select>
        </label>
        <label class="field">Estilo de las conexiones
          <select :value="draft.connections ?? 'solid'" @change="draft.connections = ($event.target as HTMLSelectElement).value as DiagramAppearance['connections']">
            <option value="solid">Continuas</option><option value="dashed">Discontinuas</option>
          </select>
        </label>
        <label class="field">Símbolo de atributo
          <select :value="draft.attributeSymbol ?? 'ellipse'" @change="draft.attributeSymbol = ($event.target as HTMLSelectElement).value as DiagramAppearance['attributeSymbol']">
            <option value="ellipse">Óvalo</option><option value="circle">Círculo con nombre</option>
          </select>
        </label>
      </div>
      <div class="dialog-actions">
        <button type="button" class="button" @click="draft = {}">Restablecer ajustes</button>
        <button type="button" class="button" @click="dialog?.close()">Cancelar</button>
        <button type="submit" class="button primary">Aplicar</button>
      </div>
    </form>
  </dialog>
</template>
