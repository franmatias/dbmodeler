<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ClipboardPlus, Download, GitFork, Plus, Printer, Save, Trash2 } from 'lucide-vue-next'
import ProjectWorkspace from '../../components/ProjectWorkspace.vue'
import { useProjectWorkspace } from '../../composables/useProjectWorkspace'
import { MAX_PROBLEM_NOTES, MAX_PROBLEM_NOTE_LENGTH, problemNoteCategories, type ProblemNoteCategory } from '../../domain/model/problemNotes'
import { filename, newId } from '../../domain/model/project'
import { addHighlightsToEr, copyHighlightsToNotes, erCandidates } from '../../domain/model/problemAnalysis'
import { analysisNameKey, emptyAnalysisNotes, MAX_ANALYSIS_ITEMS, type AnalysisNotes } from '../../domain/model/analysisNotes'
import { download } from '../../services/download'
import ProblemEditor from './ProblemEditor.vue'
import ProblemAnalysisNotes from './ProblemAnalysisNotes.vue'
import { highlightedFragments, plainProblemHtml, problemMarkdown } from './problemFormatting'

const props = defineProps<{ id: string }>()
const { store, loading, error } = useProjectWorkspace(() => props.id)
const draft = ref<Partial<Record<ProblemNoteCategory, string>>>({})
const analysisMessage = ref('')
const erDialog = ref<HTMLDialogElement>()
const erDraft = ref(erCandidates([]))
const erError = ref('')
const selectedText = ref('')
const fragments = computed(() => {
  const html = store.active?.project.descriptionHtml
  return html?.includes('data-annotation') ? highlightedFragments(html) : []
})
const canAddToEr = computed(() => fragments.value.some(({ category, text }) =>
  text.length <= 120 && ['entity', 'weak', 'attribute', 'relationship'].includes(category),
))
const entityOptions = computed(() => [...new Set([
  ...store.active?.models.er.entities.map(({ name }) => name) ?? [],
  ...erDraft.value.entities.filter(({ include }) => include).map(({ name }) => name),
])].sort((a, b) => a.localeCompare(b, 'es')))
const hasErSelection = computed(() => erDraft.value.entities.some(({ include }) => include)
  || erDraft.value.attributes.some(({ owner }) => entityOptions.value.includes(owner))
  || erDraft.value.relationships.some(({ from, to }) => entityOptions.value.includes(from) && entityOptions.value.includes(to)))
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
    const candidates = erCandidates(marks).entities
    if (candidates.length) {
      const entities = (project.analysisNotes ??= emptyAnalysisNotes()).entities
      const existing = new Set(entities.map(({ name }) => analysisNameKey(name)))
      for (const { name } of candidates) {
        const key = analysisNameKey(name)
        if (existing.has(key) || entities.length >= MAX_ANALYSIS_ITEMS) continue
        entities.push({ id: newId(), name, attributes: [] })
        existing.add(key)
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
  erDraft.value = erCandidates(fragments.value)
  erError.value = ''
  erDialog.value?.showModal()
}

function applyErSelection() {
  if (!hasErSelection.value) return
  try {
    store.edit((document) => {
      const { entities, attributes, relationships, skipped } = addHighlightsToEr(document, erDraft.value)
      const total = entities + attributes + relationships
      analysisMessage.value = total ? `Modelo ER actualizado. Nuevos elementos: ${entities} entidades, ${attributes} atributos y ${relationships} relaciones.`
        : 'No se añadieron elementos nuevos al modelo ER.'
      if (skipped) analysisMessage.value += ' Los atributos y relaciones sin asignación quedaron pendientes.'
    })
    erDialog.value?.close()
  } catch (reason) { erError.value = (reason as Error).message }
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
          <button type="button" class="button" :disabled="!canAddToEr" @click="openErDialog"><GitFork :size="16" /> Añadir resaltados al modelo ER</button>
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
      <dialog ref="erDialog" class="dialog problem-insert-dialog" aria-labelledby="problem-er-title">
        <form @submit.prevent="applyErSelection">
          <h2 id="problem-er-title">Añadir resaltados al modelo ER</h2>
          <p>Selecciona las entidades y asigna los atributos y los extremos de cada relación. Podrás definir las cardinalidades y las relaciones identificadoras en el diagrama.</p>
          <fieldset v-if="erDraft.entities.length" class="problem-er-group">
            <legend>Entidades detectadas</legend>
            <label v-for="item in erDraft.entities" :key="item.name" class="check">
              <input v-model="item.include" type="checkbox" /> {{ item.name }} <small v-if="item.weak">· Débil</small>
            </label>
          </fieldset>
          <fieldset v-if="erDraft.attributes.length" class="problem-er-group">
            <legend>Atributos detectados</legend>
            <label v-for="item in erDraft.attributes" :key="item.name" class="field">{{ item.name }}
              <select v-model="item.owner" :aria-label="'Entidad de ' + item.name">
                <option value="">Sin asignar</option>
                <option v-for="name in entityOptions" :key="name" :value="name">{{ name }}</option>
              </select>
            </label>
          </fieldset>
          <fieldset v-if="erDraft.relationships.length" class="problem-er-group">
            <legend>Relaciones detectadas</legend>
            <div v-for="item in erDraft.relationships" :key="item.name" class="problem-er-relation">
              <strong>{{ item.name }}</strong>
              <label class="field">Primer extremo
                <select v-model="item.from" :aria-label="'Primer extremo de ' + item.name">
                  <option value="">Sin asignar</option>
                  <option v-for="name in entityOptions" :key="name" :value="name">{{ name }}</option>
                </select>
              </label>
              <label class="field">Segundo extremo
                <select v-model="item.to" :aria-label="'Segundo extremo de ' + item.name">
                  <option value="">Sin asignar</option>
                  <option v-for="name in entityOptions" :key="name" :value="name">{{ name }}</option>
                </select>
              </label>
            </div>
          </fieldset>
          <p v-if="erError" class="alert" role="alert">{{ erError }}</p>
          <div class="dialog-actions">
            <button type="button" class="button" @click="erDialog?.close()">Cancelar</button>
            <button type="submit" class="button primary" :disabled="!hasErSelection">Añadir al modelo ER</button>
          </div>
        </form>
      </dialog>
    </div>
  </ProjectWorkspace>
</template>
