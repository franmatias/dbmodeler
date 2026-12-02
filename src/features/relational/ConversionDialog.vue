<script setup lang="ts">
import { computed, ref } from 'vue'
import { convertEr, type ConversionOptions } from '../../domain/model/convert'
import { columnTypeLabel } from '../../domain/model/relational'
import type { ProjectFile } from '../../domain/model/project'

const props = defineProps<{ project: ProjectFile; applying: boolean }>()
const emit = defineEmits<{ apply: [model: ReturnType<typeof convertEr>['model'], options: ConversionOptions] }>()
const modal = ref<HTMLDialogElement>()
const opened = ref(false)
const options = ref<ConversionOptions>({ naming: 'snake_case', keyStrategy: 'natural', pluralTables: false, fkSuffix: '_id' })
const preview = computed(() => opened.value ? convertEr(props.project, options.value) : undefined)
const previous = computed(() => props.project.models.relational?.tables ?? [])
const changes = computed(() => {
  const current = new Map(previous.value.map((table) => [table.id, table]))
  const next = new Map(preview.value?.model.tables.map((table) => [table.id, table]))
  return {
    added: [...next.values()].filter((table) => !current.has(table.id)),
    updated: [...next.values()].filter((table) => current.has(table.id) && JSON.stringify(current.get(table.id)) !== JSON.stringify(table)),
    removed: [...current.values()].filter((table) => !next.has(table.id)),
  }
})

function open() {
  const { naming, keyStrategy, pluralTables, fkSuffix } = props.project.settings
  options.value = { naming, keyStrategy, pluralTables, fkSuffix }
  opened.value = true
  modal.value?.showModal()
}

function apply() {
  if (!preview.value || preview.value.errors.length || props.applying) return
  emit('apply', preview.value.model, { ...options.value })
}

defineExpose({ open, close: () => modal.value?.close() })
</script>

<template>
  <dialog ref="modal" class="dialog conversion-dialog" aria-labelledby="convert-title" @close="opened = false">
    <form class="rel-form" @submit.prevent="apply">
      <h2 id="convert-title">Convertir modelo ER</h2>
      <div class="diagram-settings-fields">
        <label class="field">Convención de nombres
          <select v-model="options.naming"><option>snake_case</option><option>camelCase</option><option>PascalCase</option></select>
        </label>
        <label class="field">Estrategia de claves
          <select v-model="options.keyStrategy"><option value="natural">Natural</option><option value="surrogate">Sustituta</option></select>
        </label>
        <label class="field">Sufijo de FK simple<input v-model.trim="options.fkSuffix" maxlength="24" /></label>
        <label class="check"><input v-model="options.pluralTables" type="checkbox" /> Nombres de tabla en plural</label>
      </div>
      <template v-if="preview">
        <section v-if="preview.errors.length" class="conversion-errors" aria-label="Errores de conversión">
          <h3>Corrige el modelo para continuar</h3>
          <ul>
            <li v-for="(problem, index) in preview.errors" :key="index">
              <span>{{ problem.code }} · {{ problem.text }}</span>
              <RouterLink v-if="problem.elementId" class="subtype-link"
                :to="{ name: 'er', params: { id: project.project.id }, query: { element: problem.elementId } }">Abrir en ER</RouterLink>
            </li>
          </ul>
        </section>
        <template v-else>
          <p v-if="previous.length">Al aplicar, se regenerará el esquema relacional. Se guardará una copia del esquema anterior.</p>
          <p class="conversion-count" aria-live="polite">{{ changes.added.length }} nuevas · {{ changes.updated.length }} modificadas · {{ changes.removed.length }} eliminadas</p>
          <details v-if="changes.removed.length"><summary>Tablas que se eliminarán</summary><ul><li v-for="table in changes.removed" :key="table.id">{{ table.name }}</li></ul></details>
          <details open>
            <summary>Tablas resultantes ({{ preview.model.tables.length }})</summary>
            <ul class="conversion-tables">
              <li v-for="table in preview.model.tables" :key="table.id">
                <strong>{{ table.name }}</strong>
                <span v-for="column in table.columns" :key="column.id" class="conversion-column">
                  {{ column.name }} <small>{{ columnTypeLabel(column.type) }}</small>
                  <small v-if="table.primaryKey.includes(column.id)"> · PK</small>
                  <small v-if="table.foreignKeys.some((key) => key.columns.includes(column.id))"> · FK</small>
                </span>
              </li>
            </ul>
          </details>
          <details v-if="preview.explanations.length">
            <summary>Reglas aplicadas</summary>
            <ul class="conversion-rules"><li v-for="(line, index) in preview.explanations" :key="index">{{ line }}</li></ul>
          </details>
        </template>
      </template>
      <div class="dialog-actions">
        <button type="button" class="button" :disabled="applying" @click="modal?.close()">Cancelar</button>
        <button type="submit" class="button primary"
          :disabled="!preview || !!preview.errors.length || applying">{{ applying ? 'Aplicando…' : 'Aplicar conversión' }}</button>
      </div>
    </form>
  </dialog>
</template>
