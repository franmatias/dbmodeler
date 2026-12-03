<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Mark } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { Bold, Italic, Underline, Strikethrough, List, ListOrdered, Quote, Code2, Highlighter, ImagePlus, Redo2, Undo2 } from 'lucide-vue-next'
import ProblemMermaid from './ProblemMermaid.vue'
import { annotationAttributes, annotations, isAnnotation } from '../../domain/model/problemAnnotations'
import { embedProblemImage, maxEmbeddedImages, plainProblemHtml, rasterizeProblemImage, sanitizeProblemHtml } from './problemFormatting'
import { MAX_MERMAID_LENGTH, renderProblemMermaid } from './problemMermaid'

const props = defineProps<{ projectId: string; description?: string; html?: string }>()
const emit = defineEmits<{ update: [html: string, text: string]; selection: [text: string] }>()
const picture = ref<HTMLInputElement>()
const uploading = ref(false)
const showHighlights = ref(true)
const mermaidDialog = ref<HTMLDialogElement>()
const mermaidCode = ref('')
const mermaidError = ref('')
const renderingMermaid = ref(false)
let mermaidPosition = 0
const message = ref('')
const revision = ref(0)
const headings = [1, 2, 3, 4, 5, 6] as const
type Level = typeof headings[number]

const SemanticHighlight = Mark.create({
  name: 'semanticHighlight',
  addAttributes() { return { annotation: { default: null, rendered: false } } },
  parseHTML() {
    return [{ tag: 'mark[data-annotation]', getAttrs: (element) => {
      const tag = element.getAttribute('data-annotation') ?? ''
      return isAnnotation(tag) ? { annotation: tag } : false
    } }]
  },
  renderHTML({ mark }) {
    const key = String(mark.attrs.annotation ?? '')
    return ['mark', isAnnotation(key) ? annotationAttributes(key) : {}, 0]
  },
})

const editor = useEditor({
  extensions: [StarterKit.configure({ link: false }),
    SemanticHighlight, Image.configure({ allowBase64: true })],
  editorProps: {
    attributes: { class: 'problem-description', role: 'textbox', 'aria-label': 'Descripción del problema',
      'aria-multiline': 'true', 'aria-describedby': 'problem-hint' },
    transformPastedHTML: (html) => sanitizeProblemHtml(html, false),
    handleDrop: (_view, event) => Boolean(event.dataTransfer?.files.length),
  },
  onTransaction: ({ editor }) => {
    revision.value++
    const { from, to } = editor.state.selection
    emit('selection', editor.state.doc.textBetween(from, to, ' '))
  },
  onUpdate: ({ editor }) => emit('update', editor.getHTML(), editor.getText()),
})

watch([editor, () => props.projectId], ([instance]) => {
  if (!instance) return
  instance.commands.setContent(props.html === undefined ? plainProblemHtml(props.description ?? '') : sanitizeProblemHtml(props.html),
    { emitUpdate: false })
  message.value = ''
}, { immediate: true })

const activeHeading = computed(() => {
  revision.value
  return headings.find((level) => editor.value?.isActive('heading', { level })) ?? 0
})
const diagrams = computed(() => {
  revision.value
  const sources: string[] = []
  editor.value?.state.doc.descendants((node) => {
    if (node.type.name === 'codeBlock' && node.attrs.language === 'mermaid' && node.textContent.trim()) sources.push(node.textContent)
  })
  return sources
})

function setHeading(event: Event) {
  const level = Number((event.target as HTMLSelectElement).value) as Level | 0
  const chain = editor.value?.chain().focus()
  if (level) chain?.setHeading({ level }).run()
  else chain?.setParagraph().run()
}

function setAnnotation(event: Event) {
  const field = event.target as HTMLSelectElement
  const tag = field.value
  if (isAnnotation(tag)) {
    showHighlights.value = true
    editor.value?.chain().focus().setMark('semanticHighlight', { annotation: tag }).run()
  }
  else if (tag === 'clear') editor.value?.chain().focus().unsetMark('semanticHighlight').run()
  field.value = ''
}

function insertImage(src: string, alt: string, position: number) {
  const instance = editor.value
  if (!instance || instance.isDestroyed) return
  let used = 0
  instance.state.doc.descendants((node) => { if (node.type.name === 'image') used += node.attrs.src?.length ?? 0 })
  if (used + src.length > maxEmbeddedImages) throw new Error('El enunciado ha alcanzado su límite de imágenes. Elimina una o inserta una más pequeña.')
  if (!instance.chain().focus().insertContentAt(position, { type: 'image', attrs: { src, alt } }).run()) {
    throw new Error('No se pudo insertar la imagen en esta posición.')
  }
}

async function addImage(event: Event) {
  const field = event.target as HTMLInputElement
  const file = field.files?.[0]
  field.value = ''
  const instance = editor.value
  if (!file || !instance || uploading.value) return
  const projectId = props.projectId
  uploading.value = true
  message.value = ''
  try {
    const src = await embedProblemImage(file)
    if (instance.isDestroyed || props.projectId !== projectId) return
    insertImage(src, file.name.replace(/\.[^.]+$/, '').slice(0, 250), instance.state.selection.to)
  } catch (reason) { if (!instance.isDestroyed && props.projectId === projectId) message.value = (reason as Error).message }
  finally { uploading.value = false }
}

function addMermaid() {
  const instance = editor.value
  if (!instance) return
  mermaidPosition = instance.state.selection.to
  mermaidCode.value = ''
  mermaidError.value = ''
  mermaidDialog.value?.showModal()
}

async function insertMermaid() {
  const instance = editor.value
  if (!instance || renderingMermaid.value) return
  renderingMermaid.value = true
  mermaidError.value = ''
  const projectId = props.projectId
  try {
    const src = await rasterizeProblemImage(await renderProblemMermaid(mermaidCode.value), '#fff')
    if (instance.isDestroyed || props.projectId !== projectId) return
    insertImage(src, 'Diagrama Mermaid del enunciado', mermaidPosition)
    mermaidDialog.value?.close()
    instance.commands.focus()
  } catch (reason) { mermaidError.value = (reason as Error).message }
  finally { renderingMermaid.value = false }
}

function cancelMermaid(event: Event) {
  if (renderingMermaid.value) event.preventDefault()
}
</script>

<template>
  <div v-if="editor" class="problem-editor" :class="{ 'problem-highlights-hidden': !showHighlights }" :data-editor-revision="revision">
    <div class="problem-tools" role="group" aria-label="Formato del enunciado" @mousedown.self.prevent>
      <label class="problem-tool-select">
        <span class="sr-only">Estilo de párrafo</span>
        <select :value="activeHeading" @change="setHeading">
          <option value="0">Párrafo</option>
          <option v-for="level in headings" :key="level" :value="level">{{ level === 1 ? 'Título' : `Subtítulo ${level - 1}` }}</option>
        </select>
      </label>
      <button type="button" class="icon-button" aria-label="Negrita" title="Negrita" :aria-pressed="editor.isActive('bold')" @mousedown.prevent @click="editor.chain().focus().toggleBold().run()"><Bold :size="17" /></button>
      <button type="button" class="icon-button" aria-label="Cursiva" title="Cursiva" :aria-pressed="editor.isActive('italic')" @mousedown.prevent @click="editor.chain().focus().toggleItalic().run()"><Italic :size="17" /></button>
      <button type="button" class="icon-button" aria-label="Subrayado" title="Subrayado" :aria-pressed="editor.isActive('underline')" @mousedown.prevent @click="editor.chain().focus().toggleUnderline().run()"><Underline :size="17" /></button>
      <button type="button" class="icon-button" aria-label="Tachado" title="Tachado" :aria-pressed="editor.isActive('strike')" @mousedown.prevent @click="editor.chain().focus().toggleStrike().run()"><Strikethrough :size="17" /></button>
      <label class="problem-tool-select">
        <span class="sr-only">Resaltar por categoría</span>
        <select @change="setAnnotation">
          <option value="" selected disabled>Resaltar por categoría</option>
          <option v-for="(annotation, key) in annotations" :key="key" :value="key" :style="{ backgroundColor: annotation.color, color: '#172433' }">{{ annotation.label }}</option>
          <option value="clear">Quitar resaltado</option>
        </select>
      </label>
      <button type="button" class="icon-button" aria-label="Mostrar resaltados" title="Mostrar u ocultar resaltados"
        :aria-pressed="showHighlights" @mousedown.prevent @click="showHighlights = !showHighlights"><Highlighter :size="17" /></button>
      <button type="button" class="icon-button" aria-label="Lista con viñetas" title="Lista con viñetas" :aria-pressed="editor.isActive('bulletList')" @mousedown.prevent @click="editor.chain().focus().toggleBulletList().run()"><List :size="17" /></button>
      <button type="button" class="icon-button" aria-label="Lista numerada" title="Lista numerada" :aria-pressed="editor.isActive('orderedList')" @mousedown.prevent @click="editor.chain().focus().toggleOrderedList().run()"><ListOrdered :size="17" /></button>
      <button type="button" class="icon-button" aria-label="Cita" title="Cita" :aria-pressed="editor.isActive('blockquote')" @mousedown.prevent @click="editor.chain().focus().toggleBlockquote().run()"><Quote :size="17" /></button>
      <button type="button" class="icon-button" aria-label="Deshacer texto" title="Deshacer texto" :disabled="!editor.can().undo()" @mousedown.prevent @click="editor.chain().focus().undo().run()"><Undo2 :size="17" /></button>
      <button type="button" class="icon-button" aria-label="Rehacer texto" title="Rehacer texto" :disabled="!editor.can().redo()" @mousedown.prevent @click="editor.chain().focus().redo().run()"><Redo2 :size="17" /></button>
      <button type="button" class="button" :disabled="uploading" @mousedown.prevent @click="picture?.click()"><ImagePlus :size="16" /> Imagen</button>
      <input ref="picture" type="file" accept=".png,.svg,image/png,image/svg+xml" aria-label="Insertar imagen PNG o SVG" hidden @change="addImage" />
      <button type="button" class="button" @mousedown.prevent @click="addMermaid"><Code2 :size="16" /> Mermaid</button>
      <button type="button" class="button" @mousedown.prevent @click="editor.chain().focus().unsetAllMarks().clearNodes().run()">Quitar formato</button>
    </div>
    <p v-if="message" class="alert problem-editor-alert" role="alert">{{ message }}</p>
    <EditorContent :editor="editor" />
    <section v-if="diagrams.length" class="problem-previews" aria-label="Vista previa de Mermaid">
      <h3>Diagramas Mermaid</h3>
      <ProblemMermaid v-for="(source, index) in diagrams" :key="index" :source="source" />
    </section>
    <dialog ref="mermaidDialog" class="dialog problem-insert-dialog" aria-labelledby="problem-mermaid-title" @cancel="cancelMermaid">
      <form @submit.prevent="insertMermaid">
        <h2 id="problem-mermaid-title">Insertar diagrama Mermaid</h2>
        <label class="field">Código Mermaid
          <textarea v-model="mermaidCode" rows="9" :maxlength="MAX_MERMAID_LENGTH" :disabled="renderingMermaid"
            spellcheck="false" autofocus placeholder="flowchart LR" />
        </label>
        <p v-if="mermaidError" class="alert" role="alert">{{ mermaidError }}</p>
        <div class="dialog-actions">
          <button type="button" class="button" :disabled="renderingMermaid" @click="mermaidDialog?.close()">Cancelar</button>
          <button type="submit" class="button primary" :disabled="!mermaidCode.trim() || renderingMermaid">
            {{ renderingMermaid ? 'Representando…' : 'Insertar imagen' }}
          </button>
        </div>
      </form>
    </dialog>
  </div>
</template>
