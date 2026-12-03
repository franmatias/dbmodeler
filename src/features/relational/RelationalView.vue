<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { ArrowDown, ArrowLeft, ArrowUp, Download, GitBranch, KeyRound, Link2, Plus, Redo2, RotateCcw, Table2, Trash2, Undo2 } from 'lucide-vue-next'
import ThemePicker from '../../components/ThemePicker.vue'
import { filename, newId, type RelationalDiagramLayout } from '../../domain/model/project'
import type { ConversionOptions } from '../../domain/model/convert'
import { columnTypes, defaultType, deleteColumns, validateRelational, type Column, type ColumnType, type ForeignKey,
  type RelationalModel, type Table } from '../../domain/model/relational'
import { readProjectState, writeRelationalBackup } from '../../services/storage'
import { download } from '../../services/download'
import { useProjectStore } from '../../stores/project'
import { es } from '../../i18n/es'
import ForeignKeyDialog from './ForeignKeyDialog.vue'
import QuickHelp from '../er/QuickHelp.vue'
import ConversionDialog from './ConversionDialog.vue'
import RelationalDiagram from './RelationalDiagram.vue'

const props = defineProps<{ id: string }>()
const store = useProjectStore()
const selection = ref('')
const loading = ref(true)
const error = ref('')
const nameInput = ref<HTMLInputElement>()
const fkDialog = ref<InstanceType<typeof ForeignKeyDialog>>()
const conversionDialog = ref<InstanceType<typeof ConversionDialog>>()
const backupDialog = ref<HTMLDialogElement>()
const backup = shallowRef<RelationalModel>()
const applying = ref(false)
const showDiagram = ref(true)
const notice = ref('')
const deleteDialog = ref<HTMLDialogElement>()
const deletion = ref<{ id: string; label: string; dependencies: number; column: boolean }>()
const emptyModel: RelationalModel = { tables: [] }
const model = computed(() => store.active?.models.relational ?? emptyModel)
const table = computed(() => model.value.tables.find(({ id }) => id === selection.value) ?? model.value.tables[0])

watch(() => props.id, (id, _, invalidate) => {
  let current = true
  invalidate(() => { current = false })
  store.open(undefined)
  loading.value = true
  error.value = ''
  notice.value = ''
  backup.value = undefined
  selection.value = ''
  void readProjectState(id).then((record) => {
    if (!current) return
    store.open(record?.document, record?.checkpoint)
    backup.value = record?.relationalBackup
    if (!record) error.value = 'No se encontró el proyecto.'
  }).catch(() => { if (current) error.value = 'No se pudo abrir el proyecto.' })
    .finally(() => { if (current) loading.value = false })
}, { immediate: true })

onBeforeRouteLeave(async () => { await store.flush(); return store.status !== 'error' })
function visibility() { if (document.visibilityState === 'hidden') void store.flush() }
function beforeUnload(event: BeforeUnloadEvent) {
  if (store.status !== 'saved') { event.preventDefault(); event.returnValue = true }
}
onMounted(() => {
  window.addEventListener('beforeunload', beforeUnload)
  document.addEventListener('visibilitychange', visibility)
})
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', beforeUnload)
  document.removeEventListener('visibilitychange', visibility)
})

function change(update: (model: RelationalModel) => void) {
  error.value = ''
  notice.value = ''
  try {
    store.edit((document) => {
      const model = document.models.relational ??= { tables: [] }
      update(model)
      const problem = validateRelational(model)
      if (problem) throw new Error(problem)
    })
    return true
  } catch (reason) {
    error.value = (reason as Error).message
    return false
  }
}
function saveLayout(layout: RelationalDiagramLayout) {
  store.edit((document) => { document.relationalLayout = layout })
}

async function applyConversion(next: RelationalModel, options: ConversionOptions) {
  const project = store.active
  if (!project || applying.value) return
  applying.value = true
  error.value = ''
  notice.value = ''
  try {
    const previous = project.models.relational
    const changed = JSON.stringify(previous) !== JSON.stringify(next)
    if (changed && previous?.tables.length) {
      await store.flush()
      if (store.status === 'error') throw new Error('No se pudo guardar el esquema actual.')
      await writeRelationalBackup(project.project.id, previous)
      if (store.active !== project) throw new Error('El proyecto cambió durante la conversión.')
      backup.value = previous
    }
    store.edit((document) => {
      document.models.relational = next
      Object.assign(document.settings, options)
    })
    conversionDialog.value?.close()
    notice.value = changed ? `Conversión aplicada. Se generaron ${next.tables.length} tablas.` : 'El esquema ya está actualizado.'
  } catch (reason) {
    conversionDialog.value?.close()
    error.value = (reason as Error).message
  } finally { applying.value = false }
}

function restorePrevious() {
  const model = backup.value
  if (!model) return
  store.edit((document) => { document.models.relational = structuredClone(model) })
  backupDialog.value?.close()
  notice.value = 'Se recuperó el esquema anterior a la conversión.'
}

function editTable(update: (table: Table, model: RelationalModel) => void) {
  const id = table.value?.id
  return change((model) => {
    const target = model.tables.find((table) => table.id === id)
    if (target) update(target, model)
  })
}

function editColumn(id: string, patch: (column: Column, table: Table) => void) {
  return editTable((table) => {
    const column = table.columns.find((column) => column.id === id)
    if (column) patch(column, table)
  })
}

function uniqueName(prefix: string, items: { name: string }[]) {
  const used = new Set(items.map(({ name }) => name.toLowerCase()))
  let index = 1
  while (used.has(`${prefix}_${index}`)) index++
  return `${prefix}_${index}`
}

async function addTable() {
  const id = newId()
  const column = { id: newId(), name: 'id', type: defaultType('integer'), nullable: false }
  if (!change((model) => model.tables.push({
    id, name: uniqueName('tabla', model.tables), columns: [column], primaryKey: [column.id],
    foreignKeys: [], uniques: [], checks: [], indexes: [],
  }))) return
  selection.value = id
  await nextTick()
  nameInput.value?.focus()
  nameInput.value?.select()
}

function addColumn() {
  editTable((table) => {
    table.columns.push({ id: newId(), name: uniqueName('columna', table.columns), type: defaultType('varchar'), nullable: true })
  })
}

function value(event: Event) { return event.target as HTMLInputElement | HTMLSelectElement }

function setTableName(event: Event) {
  const field = value(event)
  const proposed = field.value.trim()
  if (!editTable((table) => { table.name = proposed })) field.value = table.value?.name ?? ''
  else field.value = proposed
}

function setColumnName(column: Column, event: Event) {
  const field = value(event)
  const proposed = field.value.trim()
  if (!editColumn(column.id, (column) => { column.name = proposed })) field.value = column.name
  else field.value = proposed
}

function setType(column: Column, event: Event) {
  const field = value(event)
  const type = defaultType(field.value as ColumnType['kind'])
  if (!editColumn(column.id, (column) => { column.type = type })) field.value = column.type.kind
}

function setParameter(column: Column, key: 'length' | 'precision' | 'scale', event: Event) {
  const field = event.target as HTMLInputElement
  const previous = column.type[key] ?? defaultType(column.type.kind)[key]
  if (!field.value || !field.checkValidity()) { field.value = String(previous); return }
  if (!editColumn(column.id, (column) => { column.type[key] = field.valueAsNumber })) field.value = String(previous)
}

function setFlag(column: Column, key: 'primary' | 'nullable' | 'autoIncrement', event: Event) {
  const field = event.target as HTMLInputElement
  const checked = field.checked
  const changed = editColumn(column.id, (item, table) => {
    if (key === 'primary') {
      if (checked) { table.primaryKey.push(item.id); item.nullable = false }
      else { table.primaryKey = table.primaryKey.filter((id) => id !== item.id); delete item.autoIncrement }
    } else item[key] = checked
  })
  if (!changed) field.checked = !checked
}

function setDefault(column: Column, event: Event) {
  const field = value(event)
  if (!editColumn(column.id, (column) => { column.default = field.value.trim() || undefined })) field.value = column.default ?? ''
}

function shift(index: number, destination: number) {
  editTable((table) => {
    if (destination < 0 || destination >= table.columns.length || index === destination) return
    const [column] = table.columns.splice(index, 1)
    table.columns.splice(destination, 0, column)
  })
}

function dropColumn(event: DragEvent, index: number) {
  const id = event.dataTransfer?.getData('application/x-dbmodeler-column')
  const original = table.value?.columns.findIndex((column) => column.id === id) ?? -1
  if (original >= 0) shift(original, index)
}

function confirmDelete(column?: Column) {
  const current = table.value
  if (!current) return
  const impacted = model.value.tables.flatMap((source) => source.foreignKeys.filter((key) => {
    const local = source.id === current.id && (!column || key.columns.includes(column.id))
    const reference = key.refTable === current.id && (!column || key.refColumns.includes(column.id))
    return local || reference
  }))
  deletion.value = { id: column?.id ?? current.id, label: column?.name ?? current.name, dependencies: impacted.length, column: !!column }
  deleteDialog.value?.showModal()
}

function applyDeletion() {
  const target = deletion.value
  if (!target) return
  if (target.column) editTable((table, model) => deleteColumns(model, table, new Set([target.id])))
  else change((model) => {
    model.tables = model.tables.filter(({ id }) => id !== target.id)
    for (const table of model.tables) table.foreignKeys = table.foreignKeys.filter((key) => key.refTable !== target.id)
  })
  deleteDialog.value?.close()
}

function saveKey(key: ForeignKey) {
  editTable((table) => {
    const existing = table.foreignKeys.findIndex(({ id }) => id === key.id)
    if (existing < 0) table.foreignKeys.push(key)
    else table.foreignKeys[existing] = { ...table.foreignKeys[existing], ...key }
  })
}

function keyLabel(key: ForeignKey) {
  const source = table.value
  const target = model.value.tables.find(({ id }) => id === key.refTable)
  const names = (table: Table | undefined, columns: string[]) => columns.map((id) => table?.columns.find((column) => column.id === id)?.name).join(', ')
  return `(${names(source, key.columns)}) → ${target?.name} (${names(target, key.refColumns)})`
}

function exportJson() {
  const project = store.active
  if (project) download(new Blob([JSON.stringify(project, null, 2)], { type: 'application/vnd.dbmodeler+json' }), filename(project.project.name) + '.dbm.json')
}
</script>

<template>
  <div class="rel-page">
    <header class="topbar">
      <div class="editor-identity">
        <RouterLink class="icon-button" to="/projects" aria-label="Mis proyectos"><ArrowLeft :size="19" /></RouterLink>
        <h1>{{ store.active?.project.name ?? 'DBModeler' }}</h1>
        <span v-if="store.active" class="save-state" :data-state="store.status" role="status"><i />{{ es[store.status] }}</span>
      </div>
      <div class="actions">
        <button v-if="store.status === 'error'" type="button" class="button" @click="store.flush()">Reintentar</button>
        <button v-if="store.active" type="button" class="button export-button" :aria-label="es.export" @click="exportJson"><Download :size="16" /><span>{{ es.export }}</span></button>
        <QuickHelp />
        <ThemePicker />
      </div>
    </header>
    <main class="rel-main">
      <p v-if="loading" role="status">Abriendo proyecto…</p>
      <p v-if="error" class="alert" role="alert">{{ error }}</p>
      <p v-if="notice" class="rel-notice" role="status">{{ notice }}</p>
      <template v-if="store.active">
        <nav class="model-tabs" aria-label="Vistas del modelo">
          <RouterLink :to="{ name: 'er', params: { id } }">Entidad–relación</RouterLink>
          <RouterLink :to="{ name: 'relational', params: { id } }">Relacional</RouterLink>
          <RouterLink :to="{ name: 'sql', params: { id } }">SQL</RouterLink>
        </nav>
        <div class="rel-layout">
          <aside class="rel-sidebar" aria-label="Tablas">
            <button type="button" class="button primary" :disabled="model.tables.length >= 500" @click="addTable"><Plus :size="16" /> Añadir tabla</button>
            <ul v-if="model.tables.length">
              <li v-for="entry in model.tables" :key="entry.id">
                <button type="button" class="rel-table-link" :aria-pressed="entry.id === table?.id" @click="selection = entry.id; error = ''">
                  <Table2 :size="16" /> {{ entry.name }}
                </button>
              </li>
            </ul>
          </aside>
          <section class="rel-editor" aria-label="Esquema relacional">
            <div class="rel-section-title">
              <h2>Esquema relacional</h2>
              <div class="actions">
                <button v-if="store.active.models.er.entities.length" type="button" class="button primary"
                  @click="conversionDialog?.open()"><GitBranch :size="16" /> Convertir modelo ER</button>
                <button v-if="backup" type="button" class="button" @click="backupDialog?.showModal()"><RotateCcw :size="16" /> Recuperar esquema anterior</button>
                <button type="button" class="icon-button" aria-label="Deshacer" title="Deshacer" :disabled="!store.canUndo" @click="store.undo(); error = ''"><Undo2 :size="17" /></button>
                <button type="button" class="icon-button" aria-label="Rehacer" title="Rehacer" :disabled="!store.canRedo" @click="store.redo(); error = ''"><Redo2 :size="17" /></button>
              </div>
            </div>
            <p v-if="store.active.project.tags?.includes('esquema-estrella')" class="muted star-grain">{{ store.active.project.description }}</p>
            <p v-if="!table" class="muted">Añade una tabla para definir sus columnas y claves.</p>
            <template v-else>
              <button type="button" class="button small diagram-toggle" :aria-expanded="showDiagram" @click="showDiagram = !showDiagram">
                {{ showDiagram ? 'Plegar diagrama' : 'Mostrar diagrama' }}
              </button>
              <RelationalDiagram v-if="showDiagram" :model="model" :layout="store.active.relationalLayout"
                :title="store.active.project.name" :selected="selection" @select="selection = $event; error = ''" @layout="saveLayout" />
              <div class="rel-table-title">
                <label class="field">Nombre de tabla<input ref="nameInput" :key="table.id" :value="table.name" maxlength="120" @change="setTableName" /></label>
                <button type="button" class="button danger" @click="confirmDelete()"><Trash2 :size="15" /> Eliminar tabla</button>
              </div>
              <div class="rel-scroll">
                <table class="rel-grid">
                  <caption class="sr-only">Columnas de {{ table.name }}</caption>
                  <thead><tr><th scope="col">Columna</th><th scope="col">Tipo portable</th><th scope="col">PK</th><th scope="col">Nulos</th><th scope="col">Autoincremento</th><th scope="col">Por defecto</th><th scope="col">Orden y borrado</th></tr></thead>
                  <tbody>
                    <tr v-for="(column, index) in table.columns" :key="column.id" @dragover.prevent @drop.prevent="dropColumn($event, index)">
                      <td><input :value="column.name" :aria-label="`Nombre de columna ${index + 1}`" maxlength="120" @change="setColumnName(column, $event)" /></td>
                      <td>
                        <select :value="column.type.kind" :aria-label="`Tipo de ${column.name}`" @change="setType(column, $event)">
                          <option v-for="type in columnTypes" :key="type" :value="type">{{ type.toUpperCase() }}</option>
                        </select>
                        <div v-if="column.type.kind === 'char' || column.type.kind === 'varchar'" class="rel-parameters">
                          <label class="field">Longitud<input type="number" min="1" max="65535" :value="column.type.length ?? defaultType(column.type.kind).length" @change="setParameter(column, 'length', $event)" /></label>
                        </div>
                        <div v-if="column.type.kind === 'decimal'" class="rel-parameters">
                          <label class="field">Precisión<input type="number" min="1" max="65" :value="column.type.precision ?? 10" @change="setParameter(column, 'precision', $event)" /></label>
                          <label class="field">Escala<input type="number" min="0" max="30" :value="column.type.scale ?? 2" @change="setParameter(column, 'scale', $event)" /></label>
                        </div>
                      </td>
                      <td><input type="checkbox" :checked="table.primaryKey.includes(column.id)" :aria-label="`Clave primaria ${column.name}`" @change="setFlag(column, 'primary', $event)" /></td>
                      <td><input type="checkbox" :checked="column.nullable" :disabled="table.primaryKey.includes(column.id)" :aria-label="`Permitir nulos en ${column.name}`" @change="setFlag(column, 'nullable', $event)" /></td>
                      <td><input type="checkbox" :checked="column.autoIncrement" :aria-label="`Autoincremento de ${column.name}`" @change="setFlag(column, 'autoIncrement', $event)" /></td>
                      <td><input :value="column.default ?? ''" :aria-label="`Valor por defecto de ${column.name}`" maxlength="1000" @change="setDefault(column, $event)" /></td>
                      <td>
                        <div class="rel-row-actions">
                          <span class="rel-drag" draggable="true" title="Arrastra para reordenar" aria-hidden="true" @dragstart="$event.dataTransfer?.setData('application/x-dbmodeler-column', column.id)">⠿</span>
                          <button type="button" class="icon-button" :aria-label="`Subir ${column.name}`" :disabled="index === 0" @click="shift(index, index - 1)"><ArrowUp :size="14" /></button>
                          <button type="button" class="icon-button" :aria-label="`Bajar ${column.name}`" :disabled="index === table.columns.length - 1" @click="shift(index, index + 1)"><ArrowDown :size="14" /></button>
                          <button type="button" class="icon-button delete-tool" :aria-label="`Eliminar columna ${column.name}`" @click="confirmDelete(column)"><Trash2 :size="14" /></button>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <button type="button" class="button" :disabled="table.columns.length >= 500" @click="addColumn"><Plus :size="16" /> Añadir columna</button>
              <div class="rel-section-title rel-foreign">
                <h3><KeyRound :size="17" /> Claves foráneas</h3>
                <button type="button" class="button" :disabled="!table.columns.length || table.foreignKeys.length >= 500 || !model.tables.some((table) => table.primaryKey.length || table.uniques.length || table.indexes.some((index) => index.unique))" @click="fkDialog?.open()">
                  <Link2 :size="16" /> Añadir clave foránea
                </button>
              </div>
              <ul v-if="table.foreignKeys.length" class="rel-foreign-list">
                <li v-for="key in table.foreignKeys" :key="key.id">
                  <div><strong v-if="key.name">{{ key.name }}</strong><div>{{ keyLabel(key) }}</div>
                    <small>ON DELETE {{ key.onDelete }} · ON UPDATE {{ key.onUpdate }}</small>
                  </div>
                  <div class="actions">
                    <button type="button" class="button small" @click="fkDialog?.open(key)">Editar clave</button>
                    <button type="button" class="icon-button delete-tool" :aria-label="`Eliminar clave ${key.name ?? keyLabel(key)}`" @click="editTable((table) => { table.foreignKeys = table.foreignKeys.filter(({ id }) => id !== key.id) })"><Trash2 :size="15" /></button>
                  </div>
                </li>
              </ul>
              <p v-else class="muted">Esta tabla aún no tiene claves foráneas.</p>
              <ForeignKeyDialog ref="fkDialog" :model="model" :source="table" @apply="saveKey" />
            </template>
          </section>
        </div>
        <ConversionDialog v-if="store.active.models.er.entities.length" ref="conversionDialog"
          :project="store.active" :applying="applying" @apply="applyConversion" />
        <dialog ref="backupDialog" class="dialog" aria-labelledby="rel-backup-title">
          <form @submit.prevent="restorePrevious">
            <h2 id="rel-backup-title">Recuperar esquema anterior</h2>
            <p>Recupera la copia guardada antes de la última conversión que reemplazó un esquema existente. Puedes deshacer esta acción.</p>
            <div class="dialog-actions">
              <button type="button" class="button" @click="backupDialog?.close()">Cancelar</button>
              <button type="submit" class="button primary">Recuperar copia</button>
            </div>
          </form>
        </dialog>
        <dialog ref="deleteDialog" class="dialog" aria-labelledby="rel-delete-title">
          <form @submit.prevent="applyDeletion">
            <h2 id="rel-delete-title">Eliminar {{ deletion?.column ? 'columna' : 'tabla' }}</h2>
            <p>¿Eliminar «{{ deletion?.label }}»?</p>
            <p v-if="deletion?.dependencies">También se eliminarán las claves foráneas afectadas ({{ deletion.dependencies }}).</p>
            <div class="dialog-actions">
              <button type="button" class="button" @click="deleteDialog?.close()">Cancelar</button>
              <button type="submit" class="button danger">Eliminar</button>
            </div>
          </form>
        </dialog>
      </template>
    </main>
  </div>
</template>
