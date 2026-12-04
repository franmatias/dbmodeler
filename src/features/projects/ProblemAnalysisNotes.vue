<script setup lang="ts">
import { computed, ref, toRaw } from 'vue'
import { analysisNameKey, analysisNotesSummary, emptyAnalysisNotes, MAX_ANALYSIS_ITEMS, MAX_ANALYSIS_NAME,
  validAnalysisNotes, type AnalysisHierarchy, type AnalysisNotes, type AnalysisRelation } from '../../domain/model/analysisNotes'
import { newId } from '../../domain/model/project'

const props = defineProps<{ notes?: AnalysisNotes; selection: string; entityHints: string[]; attributeHints: string[] }>()
const emit = defineEmits<{ update: [notes: AnalysisNotes] }>()
const notes = computed(() => props.notes ?? emptyAnalysisNotes())
const entityName = ref('')
const attributes = ref<Record<string, string>>({})
const checkedAttributes = ref<Record<string, string[]>>({})
const availableAttributes = computed(() => {
  const assigned = new Set(notes.value.entities.flatMap(({ attributes }) => attributes.map(analysisNameKey)))
  const names = new Map<string, string>()
  for (const hint of props.attributeHints) {
    const name = hint.replace(/\s+/gu, ' ').trim()
    const key = analysisNameKey(name)
    if (name && name.length <= MAX_ANALYSIS_NAME && !assigned.has(key) && !names.has(key)) names.set(key, name)
  }
  return [...names.values()]
})
const message = ref('')
const dropTarget = ref('')
const error = ref('')
const relationDialog = ref<HTMLDialogElement>()
const hierarchyDialog = ref<HTMLDialogElement>()
const relationDraft = ref({ id: '', name: '', ids: ['', ''], min: ['', ''], max: ['', ''] })
const hierarchyDraft = ref<AnalysisHierarchy>({ id: '', parent: '', children: [], kind: 'disjoint', total: false })
const printSections = computed(() => analysisNotesSummary(props.notes))
const names = computed(() => new Map(notes.value.entities.map(({ id, name }) => [id, name])))
const linked = computed(() => new Set([
  ...notes.value.relationships.flatMap(({ ends }) => ends.map(({ entityId }) => entityId)),
  ...notes.value.hierarchies.flatMap(({ parent, children }) => [parent, ...children]),
]))

function commit(change: (draft: AnalysisNotes) => void) {
  const draft = structuredClone(toRaw(notes.value))
  change(draft)
  emit('update', draft)
}

function addEntity() {
  const name = entityName.value.trim()
  if (!name || name.length > MAX_ANALYSIS_NAME || notes.value.entities.length >= MAX_ANALYSIS_ITEMS) return
  if (notes.value.entities.some((item) => analysisNameKey(item.name) === analysisNameKey(name))) {
    message.value = 'Esa entidad ya figura en las notas.'
    return
  }
  commit((draft) => draft.entities.push({ id: newId(), name, attributes: [] }))
  entityName.value = ''
  message.value = `Entidad «${name}» añadida.`
}

function addAttribute(id: string, value: string) {
  const name = value.replace(/\s+/gu, ' ').trim()
  const entity = notes.value.entities.find((item) => item.id === id)
  if (!entity || !name) return
  if (name.length > MAX_ANALYSIS_NAME || entity.attributes.length >= MAX_ANALYSIS_ITEMS) {
    message.value = 'El atributo supera el límite de longitud o de atributos de la entidad.'
    return
  }
  if (entity.attributes.some((item) => analysisNameKey(item) === analysisNameKey(name))) {
    message.value = `«${name}» ya está en ${entity.name}.`
    return
  }
  commit((draft) => draft.entities.find((item) => item.id === id)?.attributes.push(name))
  attributes.value[id] = ''
  message.value = `«${name}» añadido a ${entity.name}.`
}

function addCheckedAttributes(id: string) {
  const checked = new Set(checkedAttributes.value[id] ?? [])
  const names = availableAttributes.value.filter((name) => checked.has(name))
  const entity = notes.value.entities.find((item) => item.id === id)
  if (!entity || !names.length) return
  if (entity.attributes.length + names.length > MAX_ANALYSIS_ITEMS) {
    message.value = 'Reduce la selección para respetar el límite de atributos de la entidad.'
    return
  }
  commit((draft) => draft.entities.find((item) => item.id === id)?.attributes.push(...names))
  checkedAttributes.value = {}
  message.value = `Se añadieron ${names.length} atributos a ${entity.name}.`
}

function toggleAttribute(id: string, name: string, selected: boolean) {
  const checked = checkedAttributes.value[id] ?? []
  checkedAttributes.value[id] = selected ? [...checked, name] : checked.filter((item) => item !== name)
}

function copyDrag(event: DragEvent, entityId: string) {
  if (event.dataTransfer?.types.includes('text/plain')) {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    dropTarget.value = entityId
  }
}

function leaveCard(event: DragEvent) {
  if (!(event.relatedTarget instanceof Node) || !(event.currentTarget as HTMLElement).contains(event.relatedTarget)) dropTarget.value = ''
}

function dropAttribute(event: DragEvent, entityId: string) {
  dropTarget.value = ''
  addAttribute(entityId, event.dataTransfer?.getData('text/plain') ?? '')
}

function openRelation(item?: AnalysisRelation) {
  error.value = ''
  relationDraft.value = item ? {
    id: item.id, name: item.name, ids: item.ends.map(({ entityId }) => entityId),
    min: item.ends.map(({ min }) => String(min ?? '')), max: item.ends.map(({ max }) => String(max ?? '')),
  } : { id: '', name: '', ids: ['', ''], min: ['', ''], max: ['', ''] }
  relationDialog.value?.showModal()
}

function parseBound(value: string, upper: boolean): number | 'N' | null {
  const input = value.trim().toUpperCase()
  if (!input) return null
  if (upper && input === 'N') return 'N'
  const n = Number(input)
  if (!/^\d+$/.test(input) || !Number.isSafeInteger(n) || n < (upper ? 1 : 0)) throw new Error('Introduce un entero válido o usa N como máximo.')
  return n
}

function saveRelation() {
  const form = relationDraft.value
  error.value = ''
  if (!form.name.trim() || !form.ids.every((id) => names.value.has(id))) return
  try {
    function endpoint(index: number) {
      const min = parseBound(form.min[index], false)
      const max = parseBound(form.max[index], true)
      if (typeof min === 'number' && typeof max === 'number' && min > max) throw new Error('El mínimo debe ser menor o igual que el máximo.')
      return { entityId: form.ids[index], min: min === 'N' ? null : min, max }
    }
    const item: AnalysisRelation = { id: form.id || newId(), name: form.name.trim(), ends: [endpoint(0), endpoint(1)] }
    commit((draft) => {
      const index = draft.relationships.findIndex(({ id }) => id === item.id)
      if (index >= 0) draft.relationships[index] = item
      else if (draft.relationships.length < MAX_ANALYSIS_ITEMS) draft.relationships.push(item)
    })
    relationDialog.value?.close()
  } catch (reason) { error.value = (reason as Error).message }
}

function openHierarchy(item?: AnalysisHierarchy) {
  error.value = ''
  hierarchyDraft.value = item ? structuredClone(toRaw(item)) : { id: '', parent: '', children: [], kind: 'disjoint', total: false }
  hierarchyDialog.value?.showModal()
}

function saveHierarchy() {
  const form = hierarchyDraft.value
  const item: AnalysisHierarchy = { ...form, id: form.id || newId(), children: form.children.filter((id) => id !== form.parent) }
  if (!item.parent || !item.children.length) { error.value = 'Elige un supertipo y al menos un subtipo.'; return }
  const draft = structuredClone(toRaw(notes.value))
  const index = draft.hierarchies.findIndex(({ id }) => id === item.id)
  if (index >= 0) draft.hierarchies[index] = item
  else if (draft.hierarchies.length < MAX_ANALYSIS_ITEMS) draft.hierarchies.push(item)
  if (!validAnalysisNotes(draft)) {
    error.value = 'Cada supertipo admite una especialización y las jerarquías deben quedar sin ciclos.'
    return
  }
  emit('update', draft)
  hierarchyDialog.value?.close()
}
</script>

<template>
  <div class="problem-structured-notes">
    <datalist id="analysis-entity-hints"><option v-for="name in entityHints" :key="name" :value="name" /></datalist>
    <section class="problem-note-group" aria-labelledby="analysis-entities-title">
      <h3 id="analysis-entities-title">Entidades y atributos</h3>
      <form class="problem-note-row" @submit.prevent="addEntity">
        <input v-model="entityName" list="analysis-entity-hints" aria-label="Nombre de la entidad de análisis" placeholder="Nueva entidad"
          :maxlength="MAX_ANALYSIS_NAME" />
        <button type="submit" class="button small" :disabled="!entityName.trim() || notes.entities.length >= MAX_ANALYSIS_ITEMS">Añadir entidad</button>
      </form>
      <p v-if="notes.entities.length" class="muted">Escribe un atributo, arrastra texto a la ficha o selecciona texto en el enunciado y pulsa «Usar selección».</p>
      <article v-for="entity in notes.entities" :key="entity.id" class="analysis-card" :aria-label="'Ficha de ' + entity.name"
        :class="{ 'analysis-drop-target': dropTarget === entity.id }"
        @dragover="copyDrag($event, entity.id)" @dragleave="leaveCard" @drop.prevent="dropAttribute($event, entity.id)">
        <div class="analysis-card-heading">
          <strong>{{ entity.name }}</strong>
          <button type="button" class="analysis-text-button" :disabled="linked.has(entity.id)" :aria-label="'Quitar entidad ' + entity.name"
            :title="linked.has(entity.id) ? 'La entidad se usa en una relación o jerarquía' : 'Quitar entidad'"
            @click="commit((draft) => { draft.entities = draft.entities.filter(({ id }) => id !== entity.id) })">Quitar</button>
        </div>
        <ul v-if="entity.attributes.length" class="analysis-attribute-list">
          <li v-for="attribute in entity.attributes" :key="attribute">{{ attribute }}
            <button type="button" class="analysis-text-button" :aria-label="'Quitar ' + attribute + ' de ' + entity.name"
              @click="commit((draft) => { const item = draft.entities.find(({ id }) => id === entity.id); if (item) item.attributes = item.attributes.filter((name) => name !== attribute) })">×</button>
          </li>
        </ul>
        <form class="problem-note-row" @submit.prevent="addAttribute(entity.id, attributes[entity.id] ?? '')">
          <input v-model="attributes[entity.id]" :aria-label="'Nuevo atributo de ' + entity.name"
            placeholder="Nuevo atributo" :maxlength="MAX_ANALYSIS_NAME" />
          <button type="submit" class="button small" :disabled="!attributes[entity.id]?.trim()">Añadir</button>
        </form>
        <details v-if="availableAttributes.length" class="analysis-attribute-picker">
          <summary>Elegir atributos del enunciado</summary>
          <form @submit.prevent="addCheckedAttributes(entity.id)">
            <fieldset class="problem-er-group">
              <legend>Atributos disponibles</legend>
              <label v-for="name in availableAttributes" :key="name" class="check">
                <input type="checkbox" :checked="checkedAttributes[entity.id]?.includes(name)"
                  @change="toggleAttribute(entity.id, name, ($event.target as HTMLInputElement).checked)" /> {{ name }}
              </label>
            </fieldset>
            <button type="submit" class="button small"
              :disabled="!availableAttributes.some((name) => checkedAttributes[entity.id]?.includes(name))">Añadir atributos seleccionados</button>
          </form>
        </details>
        <button type="button" class="button small" :disabled="!selection.trim()" @mousedown.prevent
          :aria-label="'Usar selección como atributo de ' + entity.name" @click="addAttribute(entity.id, selection)">Usar selección</button>
      </article>
    </section>

    <section class="problem-note-group" aria-labelledby="analysis-relations-title">
      <h3 id="analysis-relations-title">Relaciones y cardinalidades</h3>
      <div><button type="button" class="button small" :disabled="!notes.entities.length || notes.relationships.length >= MAX_ANALYSIS_ITEMS"
        @click="openRelation()">Nueva relación</button></div>
      <article v-for="item in notes.relationships" :key="item.id" class="analysis-card">
        <strong>{{ item.name }}</strong>
        <p>{{ item.ends.map(({ entityId, min, max }) => `${names.get(entityId)} (${min ?? '?'}, ${max ?? '?'})`).join(' / ') }}</p>
        <div class="actions">
          <button type="button" class="button small" :aria-label="'Editar relación ' + item.name" @click="openRelation(item)">Editar</button>
          <button type="button" class="analysis-text-button" :aria-label="'Quitar relación ' + item.name"
            @click="commit((draft) => { draft.relationships = draft.relationships.filter(({ id }) => id !== item.id) })">Quitar</button>
        </div>
      </article>
    </section>

    <section class="problem-note-group" aria-labelledby="analysis-hierarchies-title">
      <h3 id="analysis-hierarchies-title">Jerarquías</h3>
      <div><button type="button" class="button small" :disabled="notes.entities.length < 2 || notes.hierarchies.length >= MAX_ANALYSIS_ITEMS"
        @click="openHierarchy()">Nueva jerarquía</button></div>
      <article v-for="item in notes.hierarchies" :key="item.id" class="analysis-card">
        <strong>{{ names.get(item.parent) }} → {{ item.children.map((id) => names.get(id)).join(', ') }}</strong>
        <p>{{ item.kind === 'disjoint' ? 'Disjunta' : 'Solapada' }} · {{ item.total ? 'Total' : 'Parcial' }}</p>
        <div class="actions">
          <button type="button" class="button small" :aria-label="'Editar jerarquía de ' + names.get(item.parent)" @click="openHierarchy(item)">Editar</button>
          <button type="button" class="analysis-text-button" :aria-label="'Quitar jerarquía de ' + names.get(item.parent)"
            @click="commit((draft) => { draft.hierarchies = draft.hierarchies.filter(({ id }) => id !== item.id) })">Quitar</button>
        </div>
      </article>
    </section>
    <p v-if="message" class="muted" role="status">{{ message }}</p>

    <dialog ref="relationDialog" class="dialog problem-insert-dialog" aria-labelledby="draft-relation-title">
      <form @submit.prevent="saveRelation">
        <h2 id="draft-relation-title">Relación de análisis</h2>
        <label class="field">Nombre de la relación<input v-model="relationDraft.name" required :maxlength="MAX_ANALYSIS_NAME" /></label>
        <fieldset v-for="index in [0, 1]" :key="index" class="problem-er-group">
          <legend>{{ index === 0 ? 'Primer extremo' : 'Segundo extremo' }}</legend>
          <label class="field">Entidad
            <select v-model="relationDraft.ids[index]" required>
              <option value="">Selecciona una entidad</option>
              <option v-for="entity in notes.entities" :key="entity.id" :value="entity.id">{{ entity.name }}</option>
            </select>
          </label>
          <div class="problem-er-relation">
            <label class="field">Mínimo<input v-model="relationDraft.min[index]" inputmode="numeric" placeholder="Sin indicar" /></label>
            <label class="field">Máximo<input v-model="relationDraft.max[index]" placeholder="1, N o un límite" /></label>
          </div>
        </fieldset>
        <p v-if="error" class="alert" role="alert">{{ error }}</p>
        <div class="dialog-actions">
          <button type="button" class="button" @click="relationDialog?.close()">Cancelar</button>
          <button type="submit" class="button primary">Guardar relación</button>
        </div>
      </form>
    </dialog>

    <dialog ref="hierarchyDialog" class="dialog problem-insert-dialog" aria-labelledby="draft-hierarchy-title">
      <form @submit.prevent="saveHierarchy">
        <h2 id="draft-hierarchy-title">Jerarquía de análisis</h2>
        <label class="field">Supertipo
          <select v-model="hierarchyDraft.parent" required>
            <option value="">Selecciona una entidad</option>
            <option v-for="entity in notes.entities" :key="entity.id" :value="entity.id">{{ entity.name }}</option>
          </select>
        </label>
        <fieldset v-if="hierarchyDraft.parent" class="problem-er-group">
          <legend>Subtipos</legend>
          <label v-for="entity in notes.entities.filter(({ id }) => id !== hierarchyDraft.parent)" :key="entity.id" class="check">
            <input v-model="hierarchyDraft.children" type="checkbox" :value="entity.id" /> {{ entity.name }}
          </label>
        </fieldset>
        <label class="field">Compatibilidad
          <select v-model="hierarchyDraft.kind"><option value="disjoint">Disjunta</option><option value="overlapping">Solapada</option></select>
        </label>
        <label class="field">Cobertura
          <select v-model="hierarchyDraft.total"><option :value="false">Parcial</option><option :value="true">Total</option></select>
        </label>
        <p v-if="error" class="alert" role="alert">{{ error }}</p>
        <div class="dialog-actions">
          <button type="button" class="button" @click="hierarchyDialog?.close()">Cancelar</button>
          <button type="submit" class="button primary">Guardar jerarquía</button>
        </div>
      </form>
    </dialog>
  </div>
  <section v-for="section in printSections" :key="section.title" class="problem-print-only">
    <h3>{{ section.title }}</h3>
    <ul class="problem-notes"><li v-for="entry in section.entries" :key="entry">{{ entry }}</li></ul>
  </section>
</template>
