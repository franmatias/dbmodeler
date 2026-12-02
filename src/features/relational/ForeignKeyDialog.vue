<script setup lang="ts">
import { computed, ref } from 'vue'
import { newId } from '../../domain/model/project'
import { candidateKeys, columnTypeLabel, referenceActions, sameColumns, validateForeignKey,
  type ForeignKey, type RelationalModel, type Table } from '../../domain/model/relational'

const props = defineProps<{ model: RelationalModel; source: Table }>()
const emit = defineEmits<{ apply: [key: ForeignKey] }>()
const dialog = ref<HTMLDialogElement>()
const name = ref('')
const keyId = ref<string>()
const targetId = ref('')
const keyIndex = ref(0)
const columns = ref<string[]>([])
const onDelete = ref<ForeignKey['onDelete']>('NO ACTION')
const onUpdate = ref<ForeignKey['onUpdate']>('NO ACTION')
const error = ref('')
const destinations = computed(() => props.model.tables.filter((table) => candidateKeys(table).length))
const target = computed(() => destinations.value.find(({ id }) => id === targetId.value))
const keys = computed(() => target.value ? candidateKeys(target.value) : [])
const targetColumns = computed(() => keys.value[keyIndex.value] ?? [])
const nameOf = (id: string) => target.value?.columns.find((column) => column.id === id)?.name ?? ''

function open(existing?: ForeignKey) {
  keyId.value = existing?.id
  name.value = existing?.name ?? ''
  targetId.value = existing?.refTable ?? destinations.value.find(({ id }) => id !== props.source.id)?.id ?? destinations.value[0]?.id ?? ''
  keyIndex.value = existing ? Math.max(0, keys.value.findIndex((key) => sameColumns(key, existing.refColumns))) : 0
  columns.value = existing ? [...existing.columns] : targetColumns.value.map(() => '')
  onDelete.value = existing?.onDelete ?? 'NO ACTION'
  onUpdate.value = existing?.onUpdate ?? 'NO ACTION'
  error.value = ''
  dialog.value?.showModal()
}

function resetMapping() { columns.value = targetColumns.value.map(() => ''); error.value = '' }

function apply() {
  const key: ForeignKey = {
    id: keyId.value ?? newId(), name: name.value.trim() || undefined,
    columns: [...columns.value], refTable: targetId.value, refColumns: [...targetColumns.value],
    onDelete: onDelete.value, onUpdate: onUpdate.value,
  }
  error.value = validateForeignKey(props.model, props.source, key) ?? ''
  if (error.value) return
  emit('apply', key)
  dialog.value?.close()
}

defineExpose({ open })
</script>

<template>
  <dialog ref="dialog" class="dialog" aria-labelledby="fk-title">
    <form class="rel-form" @submit.prevent="apply">
      <h2 id="fk-title">{{ keyId ? 'Editar clave foránea' : 'Añadir clave foránea' }}</h2>
      <label class="field">Nombre de la clave<input v-model="name" maxlength="120" placeholder="Opcional" /></label>
      <label class="field">Tabla de destino
        <select v-model="targetId" @change="keyIndex = 0; resetMapping()">
          <option v-for="table in destinations" :key="table.id" :value="table.id">{{ table.name }}</option>
        </select>
      </label>
      <label class="field">Clave de destino
        <select v-model.number="keyIndex" @change="resetMapping()">
          <option v-for="(key, index) in keys" :key="index" :value="index">{{ key.map(nameOf).join(', ') }}</option>
        </select>
      </label>
      <label v-for="(id, index) in targetColumns" :key="id" class="field">
        Columna de origen para {{ nameOf(id) }}
        <select v-model="columns[index]" required>
          <option value="" disabled>Selecciona una columna</option>
          <option v-for="column in source.columns" :key="column.id" :value="column.id">{{ column.name }} · {{ columnTypeLabel(column.type) }}</option>
        </select>
      </label>
      <div class="field-pair">
        <label class="field">ON DELETE
          <select v-model="onDelete"><option v-for="action in referenceActions" :key="action">{{ action }}</option></select>
        </label>
        <label class="field">ON UPDATE
          <select v-model="onUpdate"><option v-for="action in referenceActions" :key="action">{{ action }}</option></select>
        </label>
      </div>
      <p v-if="error" class="alert" role="alert">{{ error }}</p>
      <div class="dialog-actions">
        <button type="button" class="button" @click="dialog?.close()">Cancelar</button>
        <button type="submit" class="button primary" :disabled="!targetColumns.length">Guardar clave</button>
      </div>
    </form>
  </dialog>
</template>
