<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ClipboardPlus, Download, GitFork, Plus, Printer, Save, Trash2 } from 'lucide-vue-next'
import ProjectWorkspace from '../../components/ProjectWorkspace.vue'
import { useProjectWorkspace } from '../../composables/useProjectWorkspace'
import { MAX_PROBLEM_NOTES, MAX_PROBLEM_NOTE_LENGTH, problemNoteCategories, type ProblemNoteCategory } from '../../domain/model/problemNotes'
import { filename, newId } from '../../domain/model/project'
import { addAnalysisNotesToEr, copyHighlightsToNotes, transferKey } from '../../domain/model/problemAnalysis'
import { analysisNameKey, emptyAnalysisNotes, MAX_ANALYSIS_ITEMS, MAX_ANALYSIS_NAME, type AnalysisNotes } from '../../domain/model/analysisNotes'
import { download } from '../../services/download'
import ProblemEditor from './ProblemEditor.vue'
import ProblemAnalysisNotes from './ProblemAnalysisNotes.vue'
import { highlightedFragments, plainProblemHtml, problemMarkdown } from './problemFormatting'

const props = defineProps<{ id: string }>()
const { store, loading, error } = useProjectWorkspace(() => props.id)
const draft = ref<Partial<Record<ProblemNoteCategory, string>>>({})
const analysisMessage = ref('')
const erDialog = ref<HTMLDialogElement>()
const excluded = ref<string[]>([])
const erError = ref('')
const erStatus = ref('')
const savingEr = ref(false)
const selectedText = ref('')
const fragments = computed(() => {
  const html = store.active?.project.descriptionHtml
  return html?.includes('data-annotation') ? highlightedFragments(html) : []
})
const transferSections = computed(() => {
  const notes = store.active?.project.analysisNotes
  if (!notes) return []
  const names = new Map(notes.entities.map(({ id, name }) => [id, name]))
  return [
    { title: 'Entidades', items: notes.entities.map(({ id, name, weak }) =>
      ({ key: transferKey.entity(id), label: weak ? name + ' · Débil' : name })) },
    { title: 'Atributos', items: notes.entities.flatMap(({ id, name, attributes }) => attributes.map((attribute) =>
      ({ key: transferKey.attribute(id, attribute), label: name + ' · ' + attribute }))) },
    { title: 'Relaciones y cardinalidades', items: notes.relationships.map(({ id, name, ends }) =>
      ({ key: transferKey.relationship(id), label: name + ' · ' + ends.map(({ entityId, min, max }) =>
        `${names.get(entityId)} (${min ?? '?'}, ${max ?? '?'})`).join(' / ') })) },
    { title: 'Jerarquías', items: notes.hierarchies.map(({ id, parent, children, kind, total }) =>
      ({ key: transferKey.hierarchy(id), label: names.get(parent) + ' → ' + children.map((child) => names.get(child)).join(', ')
        + ` · ${kind === 'disjoint' ? 'Disjunta' : 'Solapada'} · ${total ? 'Total' : 'Parcial'}` })) },
  ].filter(({ items }) => items.length)
})
const excludedSet = computed(() => new Set(excluded.value))
const selected = computed(() => new Set(transferSections.value.flatMap(({ items }) =>
  items.filter(({ key }) => !excludedSet.value.has(key)).map(({ key }) => key))))
const entityHints = computed(() => [...new Set([
  ...fragments.value.filter(({ category }) => category === 'entity' || category === 'weak').map(({ text }) => text),
  ...store.active?.project.problemNotes?.entities ?? [],
])])
const attributeHints = computed(() => [...new Set([
  ...fragments.value.filter(({ category }) => category === 'attribute').map(({ text }) => text),
  ...store.active?.project.problemNotes?.attributes ?? [],
])])
watch(() => props.id, () => { draft.value = {}; selectedText.value = ''; analysisMessage.value = ''; erDialog.value?.close() })

function update(descriptionHtml: string, description: string) {
  store.edit(({ project }) => { Object.assign(project, { description, descriptionHtml }) }, false)
}

function addHighlightsToNotes() {
  const marks = fragments.value
  store.edit(({ project }) => {
    const { added, skipped } = copyHighlightsToNotes(project, marks)
    const candidates = marks.filter(({ category, text }) =>
      (category === 'entity' || category === 'weak') && text.length <= MAX_ANALYSIS_NAME)
    if (candidates.length) {
      const entities = (project.analysisNotes ??= emptyAnalysisNotes()).entities
      const existing = new Map(entities.map((entity) => [analysisNameKey(entity.name), entity]))
      for (const { text: name, category } of candidates) {
        const key = analysisNameKey(name)
        const entity = existing.get(key)
        if (entity && category === 'weak') entity.weak = true
        if (entity || entities.length >= MAX_ANALYSIS_ITEMS) continue
        const next = { id: newId(), name, weak: category === 'weak', attributes: [] }
        entities.push(next)
        existing.set(key, next)
      }
    }
    analysisMessage.value = added === 1 ? 'Se añadió 1 nota.' : added ? `Se añadieron ${added} notas.` : 'Sin notas nuevas.'
    if (skipped) analysisMessage.value += ' Se omitieron fragmentos que superan los límites de las notas.'
  }, false)
}

function updateAnalysisNotes(notes: AnalysisNotes) {
  store.edit(({ project }) => { project.analysisNotes = notes }, false)
}

function openErDialog() {
  excluded.value = [...store.active?.project.analysisErDraft ?? []]
  erError.value = ''
  erStatus.value = ''
  erDialog.value?.showModal()
}

function toggleTransfer(key: string, checked: boolean) {
  excluded.value = checked ? excluded.value.filter((item) => item !== key) : [...excluded.value, key]
  erStatus.value = ''
}

async function saveErDialog(apply = false, close = false) {
  if (savingEr.value || (apply && !selected.value.size)) return
  savingEr.value = true
  erError.value = ''
  erStatus.value = ''
  let message = 'Selección guardada.'
  try {
    store.edit((document) => {
      const keys = new Set(transferSections.value.flatMap(({ items }) => items.map(({ key }) => key)))
      document.project.analysisErDraft = excluded.value.filter((key) => keys.has(key))
      if (!apply || !document.project.analysisNotes) return
      const { entities, attributes, relationships, hierarchies, skipped } =
        addAnalysisNotesToEr(document, document.project.analysisNotes, selected.value)
      const total = entities + attributes + relationships + hierarchies
      message = total ? `Modelo ER actualizado. Se añadieron ${total} elementos.`
        : 'No se añadieron elementos nuevos al modelo ER.'
      if (skipped) message += ` Quedaron ${skipped} elementos pendientes por entidades sin trasladar o jerarquías incompatibles.`
    }, apply)
    await store.flush()
    if (store.status === 'error') throw new Error('No se pudieron guardar los cambios. Vuelve a intentarlo.')
    if (apply) analysisMessage.value = message
    erStatus.value = message
    if (close) erDialog.value?.close()
  } catch (reason) { erError.value = (reason as Error).message }
  finally { savingEr.value = false }
}

function exportMarkdown() {
  const project = store.active?.project
  if (!project) return
  const markdown = problemMarkdown(project, project.descriptionHtml ?? plainProblemHtml(project.description ?? ''))
  download(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }), filename(project.name) + '.md')
}

function printProblem() { window.print() }

function addNote(category: ProblemNoteCategory) {
  const value = draft.value[category]?.trim()
  if (!value) return
  store.edit(({ project }) => {
    const list = (project.problemNotes ??= {})[category] ??= []
    if (list.length < MAX_PROBLEM_NOTES) list.push(value)
  }, false)
  draft.value[category] = ''
}

function editNote(category: ProblemNoteCategory, index: number, event: Event) {
  const value = (event.target as HTMLInputElement).value
  store.edit(({ project }) => {
    const list = project.problemNotes?.[category]
    if (list) list[index] = value
  }, false)
}

function removeNote(category: ProblemNoteCategory, index: number) {
  store.edit(({ project }) => { project.problemNotes?.[category]?.splice(index, 1) }, false)
}
</script>
<template>
  <ProjectWorkspace :loading="loading" :error="error">
    <div v-if="store.active" class="problem-layout">
      <section class="rel-editor project-work-panel" aria-labelledby="problem-title">
        <div class="rel-section-title">
          <h2 id="problem-title">Enunciado del problema</h2>
          <div class="actions">
            <button type="button" class="button" @click="exportMarkdown"><Download :size="16" /> Descargar Markdown</button>
            <button type="button" class="button" @click="printProblem"><Printer :size="16" /> Imprimir / PDF</button>
            <button type="button" class="button" @click="store.flush()"><Save :size="16" /> Guardar</button>
          </div>
        </div>
        <h1 class="problem-print-only">{{ store.active.project.name }}</h1>
        <ProblemEditor :key="store.active.project.id" :project-id="store.active.project.id"
          :description="store.active.project.description" :html="store.active.project.descriptionHtml"
          @update="update" @selection="selectedText = $event" />
        <div class="actions">
          <button type="button" class="button" :disabled="!fragments.length" @click="addHighlightsToNotes"><ClipboardPlus :size="16" /> Añadir resaltados a las notas</button>
          <button type="button" class="button" :disabled="!transferSections.length" @click="openErDialog"><GitFork :size="16" /> Añadir notas al modelo ER</button>
        </div>
        <p v-if="analysisMessage" class="rel-notice problem-analysis-message" role="status">{{ analysisMessage }}</p>
        <p id="problem-hint" class="muted">El enunciado y las notas se guardan en el proyecto y se incluyen al exportar su JSON.</p>
        <p v-if="store.status === 'error'" class="alert" role="alert">No se pudieron guardar los cambios. Pulsa Guardar para reintentar.</p>
      </section>
      <aside class="rel-editor project-work-panel" aria-labelledby="problem-notes-title">
        <div class="rel-section-title"><h2 id="problem-notes-title">Notas de análisis</h2></div>
        <ProblemAnalysisNotes :key="store.active.project.id" :notes="store.active.project.analysisNotes"
          :selection="selectedText" :entity-hints="entityHints" :attribute-hints="attributeHints" @update="updateAnalysisNotes" />
        <details class="analysis-free-notes" open>
          <summary>Notas libres y fragmentos</summary>
        <section v-for="(label, category) in problemNoteCategories" :key="category" class="problem-note-group" :aria-label="label">
          <h3>{{ label }}</h3>
          <ul v-if="store.active.project.problemNotes?.[category]?.length" class="problem-notes">
            <li v-for="(note, index) in store.active.project.problemNotes[category]" :key="index">
              <span class="problem-print-only">{{ note }}</span>
              <div class="problem-note-row">
                <input type="text" :value="note" :aria-label="`${label}, nota ${index + 1}`"
                  :maxlength="MAX_PROBLEM_NOTE_LENGTH" @input="editNote(category, index, $event)" />
                <button type="button" class="icon-button" :aria-label="`Borrar nota ${index + 1} de ${label}`"
                  title="Borrar nota" @click="removeNote(category, index)"><Trash2 :size="15" /></button>
              </div>
            </li>
          </ul>
          <form v-if="(store.active.project.problemNotes?.[category]?.length ?? 0) < MAX_PROBLEM_NOTES"
            class="problem-note-row" @submit.prevent="addNote(category)">
            <input v-model="draft[category]" type="text" :aria-label="`Nueva nota de ${label}`" placeholder="Nueva nota"
              :maxlength="MAX_PROBLEM_NOTE_LENGTH" />
            <button type="submit" class="icon-button" :aria-label="`Añadir nota de ${label}`"
              title="Añadir nota" :disabled="!draft[category]?.trim()"><Plus :size="17" /></button>
          </form>
        </section>
        </details>
      </aside>
      <dialog ref="erDialog" class="dialog problem-insert-dialog" aria-labelledby="problem-er-title" @cancel.prevent="saveErDialog(false, true)">
        <form @submit.prevent="saveErDialog(true)">
          <h2 id="problem-er-title">Añadir notas al modelo ER</h2>
          <p>Elige qué elementos de las notas quieres trasladar. Guarda la selección para retomarla más tarde.</p>
          <fieldset v-for="section in transferSections" :key="section.title" class="problem-er-group" :disabled="savingEr">
            <legend>{{ section.title }}</legend>
            <label v-for="item in section.items" :key="item.key" class="check">
              <input type="checkbox" :checked="!excludedSet.has(item.key)"
                @change="toggleTransfer(item.key, ($event.target as HTMLInputElement).checked)" /> {{ item.label }}
            </label>
          </fieldset>
          <p v-if="erError" class="alert" role="alert">{{ erError }}</p>
          <p v-if="erStatus" class="rel-notice" role="status">{{ erStatus }}</p>
          <div class="dialog-actions">
            <button type="button" class="button" :disabled="savingEr" @click="saveErDialog(false, true)">Cerrar</button>
            <button type="button" class="button" :disabled="savingEr" @click="saveErDialog()">Guardar</button>
            <button type="submit" class="button primary" :disabled="savingEr || !selected.size">Añadir al modelo ER</button>
          </div>
        </form>
      </dialog>
    </div>
  </ProjectWorkspace>
</template>
