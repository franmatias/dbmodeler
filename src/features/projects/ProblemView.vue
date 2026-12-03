<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { Bold, Italic, Underline, List, ListOrdered, Plus, Save, Trash2 } from 'lucide-vue-next'
import ProjectWorkspace from '../../components/ProjectWorkspace.vue'
import { useProjectWorkspace } from '../../composables/useProjectWorkspace'
import { MAX_PROBLEM_NOTES, MAX_PROBLEM_NOTE_LENGTH, problemNoteCategories, type ProblemNoteCategory } from '../../domain/model/problemNotes'
import { sanitizeProblemHtml } from './problemFormatting'

const props = defineProps<{ id: string }>()
const { store, loading, error } = useProjectWorkspace(() => props.id)
const editor = ref<HTMLElement>()
const draft = ref<Partial<Record<ProblemNoteCategory, string>>>({})
const formatState = ref<Record<string, boolean>>({})
const tools = [
  { command: 'bold', label: 'Negrita', icon: Bold },
  { command: 'italic', label: 'Cursiva', icon: Italic },
  { command: 'underline', label: 'Subrayado', icon: Underline },
  { command: 'insertUnorderedList', label: 'Lista con viñetas', icon: List },
  { command: 'insertOrderedList', label: 'Lista numerada', icon: ListOrdered },
]
let selectionRange: Range | undefined

watch([editor, () => store.active?.project.id], ([element]) => {
  const metadata = store.active?.project
  selectionRange = undefined
  formatState.value = {}
  draft.value = {}
  if (!element || !metadata) return
  if (metadata.descriptionHtml !== undefined) element.innerHTML = sanitizeProblemHtml(metadata.descriptionHtml)
  else element.textContent = metadata.description ?? ''
}, { flush: 'post' })

function trackSelection() {
  const selection = window.getSelection()
  if (!editor.value || !selection?.rangeCount || !editor.value.contains(selection.getRangeAt(0).commonAncestorContainer)) return
  selectionRange = selection.getRangeAt(0).cloneRange()
  formatState.value = Object.fromEntries(tools.map(({ command }) => [command, document.queryCommandState(command)]))
}

onMounted(() => document.addEventListener('selectionchange', trackSelection))
onUnmounted(() => document.removeEventListener('selectionchange', trackSelection))

function update() {
  const element = editor.value
  if (!element) return
  const description = element.innerText
  const descriptionHtml = sanitizeProblemHtml(element.innerHTML)
  store.edit((project) => { Object.assign(project.project, { description, descriptionHtml }) }, false)
  trackSelection()
}

function format(command: string, value?: string) {
  const element = editor.value
  if (!element) return
  const range = selectionRange
  element.focus()
  const selection = window.getSelection()
  if (selection && range && element.contains(range.commonAncestorContainer)) {
    selection.removeAllRanges()
    selection.addRange(range)
  }
  document.execCommand(command, false, value)
  update()
}

function paste(event: ClipboardEvent) {
  const text = event.clipboardData?.getData('text/plain')
  if (text) document.execCommand('insertText', false, text)
}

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
          <button type="button" class="button" @click="store.flush()"><Save :size="16" /> Guardar</button>
        </div>
        <div class="problem-editor">
          <div class="problem-tools" role="group" aria-label="Formato del enunciado">
            <button type="button" class="button" title="Párrafo" @mousedown.prevent @click="format('formatBlock', 'p')">Párrafo</button>
            <button type="button" class="button" title="Subtítulo" @mousedown.prevent @click="format('formatBlock', 'h3')">Subtítulo</button>
            <button v-for="tool in tools" :key="tool.command" type="button" class="icon-button"
              :aria-label="tool.label" :title="tool.label" :aria-pressed="formatState[tool.command] ?? false"
              @mousedown.prevent @click="format(tool.command)">
              <component :is="tool.icon" :size="17" />
            </button>
            <button type="button" class="button" @mousedown.prevent @click="format('removeFormat')">Quitar formato</button>
          </div>
          <div ref="editor" class="problem-description" contenteditable="true" role="textbox"
            aria-label="Descripción del problema" aria-multiline="true"
            aria-describedby="problem-hint" data-placeholder="Describe qué datos se necesitan y qué reglas deben cumplirse."
            @input="update" @paste.prevent="paste" @drop.prevent />
        </div>
        <p id="problem-hint" class="muted">El enunciado y las notas se guardan en el proyecto y se incluyen al exportar su JSON.</p>
        <p v-if="store.status === 'error'" class="alert" role="alert">No se pudieron guardar los cambios. Pulsa Guardar para reintentar.</p>
      </section>
      <aside class="rel-editor project-work-panel" aria-labelledby="problem-notes-title">
        <div class="rel-section-title"><h2 id="problem-notes-title">Notas de análisis</h2></div>
        <section v-for="(label, category) in problemNoteCategories" :key="category" class="problem-note-group" :aria-label="label">
          <h3>{{ label }}</h3>
          <ul v-if="store.active.project.problemNotes?.[category]?.length" class="problem-notes">
            <li v-for="(note, index) in store.active.project.problemNotes[category]" :key="index">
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
