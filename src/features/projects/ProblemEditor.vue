<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Mark } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { Bold, Italic, Underline, Strikethrough, List, ListOrdered, Quote, Code2, ImagePlus, Redo2, Undo2 } from 'lucide-vue-next'
import ProblemMermaid from './ProblemMermaid.vue'
import { annotationAttributes, annotations, isAnnotation } from '../../domain/model/problemAnnotations'
import { embedProblemImage, maxEmbeddedImages, plainProblemHtml, sanitizeProblemHtml } from './problemFormatting'

const props = defineProps<{ projectId: string; description?: string; html?: string }>()
const emit = defineEmits<{ update: [html: string, text: string] }>()
const picture = ref<HTMLInputElement>()
const uploading = ref(false)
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
  onTransaction: () => { revision.value++ },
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
  if (isAnnotation(tag)) editor.value?.chain().focus().setMark('semanticHighlight', { annotation: tag }).run()
  else if (tag === 'clear') editor.value?.chain().focus().unsetMark('semanticHighlight').run()
  field.value = ''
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
    let used = 0
    instance.state.doc.descendants((node) => { if (node.type.name === 'image') used += node.attrs.src?.length ?? 0 })
    if (used + src.length > maxEmbeddedImages) throw new Error('El enunciado ha alcanzado su límite de imágenes. Elimina una o inserta una más pequeña.')
    instance.chain().focus().insertContentAt(instance.state.selection.to, {
      type: 'image', attrs: { src, alt: file.name.replace(/\.[^.]+$/, '').slice(0, 250) },
    }).run()
  } catch (reason) { if (!instance.isDestroyed && props.projectId === projectId) message.value = (reason as Error).message }
  finally { uploading.value = false }
}

function addMermaid() {
  const instance = editor.value
  if (!instance) return
  instance.chain().focus().insertContentAt(instance.state.selection.to, [
    { type: 'codeBlock', attrs: { language: 'mermaid' }, content: [{ type: 'text', text: 'flowchart LR\n    A[Cliente] --> B[Pedido]' }] },
    { type: 'paragraph' },
  ]).run()
}
</script>

<template>
  <div v-if="editor" class="problem-editor" :data-editor-revision="revision">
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
  </div>
</template>
