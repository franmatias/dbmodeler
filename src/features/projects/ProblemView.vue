<script setup lang="ts">
import { ref, watch } from 'vue'
import { Download, Plus, Printer, Save, Trash2 } from 'lucide-vue-next'
import ProjectWorkspace from '../../components/ProjectWorkspace.vue'
import { useProjectWorkspace } from '../../composables/useProjectWorkspace'
import { MAX_PROBLEM_NOTES, MAX_PROBLEM_NOTE_LENGTH, problemNoteCategories, type ProblemNoteCategory } from '../../domain/model/problemNotes'
import { filename } from '../../domain/model/project'
import { download } from '../../services/download'
import ProblemEditor from './ProblemEditor.vue'
import { plainProblemHtml, problemMarkdown } from './problemFormatting'

const props = defineProps<{ id: string }>()
const { store, loading, error } = useProjectWorkspace(() => props.id)
const draft = ref<Partial<Record<ProblemNoteCategory, string>>>({})
watch(() => props.id, () => { draft.value = {} })

function update(descriptionHtml: string, description: string) {
  store.edit(({ project }) => { Object.assign(project, { description, descriptionHtml }) }, false)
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
          :description="store.active.project.description" :html="store.active.project.descriptionHtml" @update="update" />
        <p id="problem-hint" class="muted">El enunciado y las notas se guardan en el proyecto y se incluyen al exportar su JSON.</p>
        <p v-if="store.status === 'error'" class="alert" role="alert">No se pudieron guardar los cambios. Pulsa Guardar para reintentar.</p>
      </section>
      <aside class="rel-editor project-work-panel" aria-labelledby="problem-notes-title">
        <div class="rel-section-title"><h2 id="problem-notes-title">Notas de análisis</h2></div>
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
      </aside>
    </div>
  </ProjectWorkspace>
</template>
