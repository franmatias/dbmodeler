
<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowRight, BookOpen, Database, FolderOpen, GitFork, GraduationCap, HeartPulse, Plus, Search, ShieldCheck, ShoppingCart, Star, Upload } from 'lucide-vue-next'
import ThemePicker from '../../components/ThemePicker.vue'
import { copyProject, createProject, exampleProject, MAX_FILE_BYTES, parseProject, type ProjectFile } from '../../domain/model/project'
import { advancedExample } from '../../domain/model/advancedExample'
import { difficultyLabels, examples, exerciseLabels, topicLabels } from '../../domain/model/examples'
import { deleteProject, listProjects, readProject, writeProject } from '../../services/storage'
import { es } from '../../i18n/es'
import { getBounds, getEdges, getNodes } from '../er/diagram'

const router = useRouter()
const exampleIcons: Record<string, typeof BookOpen> = { library: BookOpen, shop: ShoppingCart, hospital: HeartPulse, university: GraduationCap, sales: Star }
const query = ref('')
const difficulty = ref<keyof typeof difficultyLabels | ''>('')
const topic = ref<keyof typeof topicLabels | ''>('')
const exerciseType = ref<keyof typeof exerciseLabels | ''>('')
const hasExampleFilters = computed(() => Boolean(query.value.trim() || difficulty.value || topic.value || exerciseType.value))
const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const searchableExamples = examples.map((example) => ({
  example,
  text: normalize([example.name, example.description, difficultyLabels[example.difficulty],
    exerciseLabels[example.kind ?? 'model'], ...example.topics.map((key) => topicLabels[key])].join(' ')),
}))
const visibleExamples = computed(() => {
  const terms = normalize(query.value.trim()).split(/\s+/).filter(Boolean)
  return searchableExamples.filter(({ example, text }) =>
    (!difficulty.value || example.difficulty === difficulty.value)
    && (!topic.value || example.topics.includes(topic.value))
    && (!exerciseType.value || (example.kind ?? 'model') === exerciseType.value)
    && terms.every((term) => text.includes(term)),
  ).map(({ example }) => example)
})

function resetExampleFilters() {
  query.value = ''
  difficulty.value = ''
  topic.value = ''
  exerciseType.value = ''
}
const projects = shallowRef<{ document: ProjectFile; preview: ReturnType<typeof preview> }[]>([])
const busy = ref(true)
const error = ref('')
const dialog = ref<HTMLDialogElement>()
const titleInput = ref<HTMLInputElement>()
const incoming = shallowRef<ProjectFile>()
const selected = shallowRef<ProjectFile>()
const action = ref<'new' | 'rename' | 'duplicate' | 'delete' | 'conflict'>('new')
const title = ref('')

function preview(document: ProjectFile) {
  const nodes = getNodes(document, document.diagrams[0])
  const bounds = getBounds(nodes)
  return {
    nodes,
    edges: getEdges(document, nodes),
    box: bounds ? [bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top].join(' ') : '',
  }
}

async function refresh() {
  projects.value = (await listProjects()).map((document) => ({ document, preview: preview(document) }))
}
async function run(operation: () => Promise<void>) {
  busy.value = true
  error.value = ''
  try { await operation() } catch (reason) {
    error.value = reason instanceof Error ? reason.message : 'La operación no se pudo completar.'
  } finally { busy.value = false }
}
onMounted(() => { void run(refresh) })

function edit(kind: typeof action.value, project?: ProjectFile) {
  selected.value = project
  action.value = kind
  title.value = kind === 'duplicate' && project ? `${project.project.name.slice(0, 110)} (copia)` : project?.project.name ?? ''
  dialog.value?.showModal()
  if (kind === 'new' || kind === 'rename' || kind === 'duplicate') titleInput.value?.select()
}

async function open(project: ProjectFile) {
  const kind = project.project.exerciseKind
  const view = kind === 'reverse' || kind === 'normalization' ? kind : kind ? 'problem'
    : project.project.tags?.includes('esquema-estrella') && project.models.relational ? 'relational' : 'er'
  await router.push({ name: view, params: { id: project.project.id } })
}

async function saveNew(project: ProjectFile) {
  await writeProject(project)
  await open(project)
}

function apply() {
  const project = selected.value
  const proposed = title.value.trim()
  const kind = action.value
  if (kind !== 'delete' && !proposed) return
  dialog.value?.close()
  void run(async () => {
    if (kind === 'delete' && project) await deleteProject(project.project.id)
    if (kind === 'rename' && project) await writeProject({
      ...project, project: { ...project.project, name: proposed, updatedAt: new Date().toISOString() },
    })
    if (kind === 'new') return saveNew(createProject(proposed))
    if (kind === 'duplicate' && project) return saveNew(copyProject(project, proposed))
    await refresh()
  })
}

function importFile(event: Event) {
  const picker = event.target as HTMLInputElement
  const file = picker.files?.[0]
  picker.value = ''
  if (!file) return
  void run(async () => {
    if (file.size > MAX_FILE_BYTES) throw new Error('El archivo supera los 5 MB.')
    const project = parseProject(await file.text())
    if (await readProject(project.project.id)) {
      incoming.value = project
      edit('conflict')
    } else await saveNew(project)
  })
}

function resolveConflict(replace: boolean) {
  const project = incoming.value
  dialog.value?.close()
  incoming.value = undefined
  if (project) void run(() => saveNew(replace ? project : copyProject(project, `${project.project.name.slice(0, 110)} (copia)`)))
}

const date = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short' })
const dialogTitle = {
  new: es.create, rename: 'Renombrar proyecto', duplicate: 'Duplicar proyecto',
  delete: 'Eliminar proyecto', conflict: 'El proyecto ya existe',
}
</script>

<template>
  <div class="project-page">
    <header class="topbar">
      <RouterLink class="brand" to="/projects"><span class="brand-icon"><Database :size="19" /></span> DBModeler</RouterLink>
      <ThemePicker />
    </header>
    <main class="project-main">
      <section class="project-heading">
        <h1>{{ es.projects }}</h1>
        <p>Diseña modelos entidad–relación en notación Chen.</p>
        <div class="actions">
          <button type="button" class="button primary" :disabled="busy" @click="edit('new')"><Plus :size="17" /> {{ es.create }}</button>
          <label class="button file-button" :class="{ 'is-disabled': busy }"><Upload :size="17" /> {{ es.import }}
            <input type="file" accept=".json,application/json,application/vnd.dbmodeler+json" :disabled="busy" @change="importFile" />
          </label>
        </div>
      </section>
      <p v-if="error" class="alert" role="alert">{{ error }}</p>
      <section class="project-list" aria-label="Proyectos guardados">
        <p v-if="busy && !projects.length" role="status">Cargando proyectos…</p>
        <div v-else-if="!projects.length" class="project-empty">
          <span class="empty-icon"><FolderOpen :size="25" /></span>
          <h2>Crea tu primer diagrama</h2>
          <p>Explora clientes y pedidos para empezar por un modelo básico.</p>
          <button type="button" class="button" :disabled="busy" @click="run(() => saveNew(exampleProject()))"><BookOpen :size="17" /> {{ es.example }}</button>
        </div>
        <ul v-else class="project-grid">
          <li v-for="{ document: project, preview } in projects" :key="project.project.id" class="project-card">
            <div class="project-preview" aria-hidden="true">
              <svg v-if="preview.box" :viewBox="preview.box">
                <line v-for="edge in preview.edges" :key="edge.key" :x1="edge.from.x" :y1="edge.from.y" :x2="edge.to.x" :y2="edge.to.y" />
                <g v-for="node in preview.nodes" :key="node.id" :transform="`translate(${node.x} ${node.y})`">
                  <polygon v-if="node.relationship" points="0,-42 85,0 0,42 -85,0" />
                  <rect v-else x="-76" y="-25" width="152" height="50" />
                </g>
              </svg>
              <span v-else class="muted">Diagrama vacío</span>
              <GitFork :size="15" class="preview-mark" />
            </div>
            <div class="project-card-body">
              <button type="button" class="project-title" :disabled="busy" @click="open(project)">{{ project.project.name }} <ArrowRight :size="16" /></button>
              <p><time :datetime="project.project.updatedAt">{{ date.format(new Date(project.project.updatedAt)) }}</time> · {{ project.models.er.entities.length }} entidades</p>
              <div class="card-actions">
                <button type="button" :disabled="busy" @click="edit('rename', project)">Renombrar</button>
                <button type="button" :disabled="busy" @click="edit('duplicate', project)">Duplicar</button>
                <button type="button" :disabled="busy" @click="edit('delete', project)">Eliminar</button>
              </div>
            </div>
          </li>
        </ul>
        <button v-if="projects.length" type="button" class="button" :disabled="busy" @click="run(() => saveNew(exampleProject()))"><BookOpen :size="17" /> {{ es.example }}</button>
      </section>
      <section class="advanced-example" aria-labelledby="advanced-example-title">
        <span class="empty-icon"><GitFork :size="23" /></span>
        <div>
          <h2 id="advanced-example-title">Campus de formación</h2>
          <p>Explora dos niveles de jerarquía, una entidad débil, una relación reflexiva y cardinalidades exactas.</p>
        </div>
        <button type="button" class="button" :disabled="busy" @click="run(() => saveNew(advancedExample()))">
          <BookOpen :size="17" /> Abrir ejemplo avanzado
        </button>
      </section>
      <section class="examples-gallery" aria-labelledby="gallery-title">
        <h2 id="gallery-title">Galería de ejemplos</h2>
        <p>Cada ejemplo se abre como un proyecto editable independiente.</p>
        <div class="example-filters" role="group" aria-label="Buscar y filtrar ejemplos">
          <label class="field">Buscar ejemplos
            <span class="example-search">
              <Search :size="15" aria-hidden="true" />
              <input v-model="query" type="search" placeholder="Nombre o concepto" />
            </span>
          </label>
          <label class="field">Dificultad
            <select v-model="difficulty">
              <option value="">Todas las dificultades</option>
              <option v-for="(label, value) in difficultyLabels" :key="value" :value="value">{{ label }}</option>
            </select>
          </label>
          <label class="field">Tema
            <select v-model="topic">
              <option value="">Todos los temas</option>
              <option v-for="(label, value) in topicLabels" :key="value" :value="value">{{ label }}</option>
            </select>
          </label>
          <label class="field">Tipo de ejercicio
            <select v-model="exerciseType">
              <option value="">Todos los tipos</option>
              <option v-for="(label, value) in exerciseLabels" :key="value" :value="value">{{ label }}</option>
            </select>
          </label>
          <button type="button" class="button" :disabled="!hasExampleFilters" @click="resetExampleFilters">Limpiar filtros</button>
        </div>
        <p class="example-results" role="status" aria-live="polite">{{ visibleExamples.length }} de {{ examples.length }} ejemplos</p>
        <p v-if="!visibleExamples.length" class="examples-empty">Ningún ejemplo coincide con los filtros.</p>
        <ul v-else class="examples-grid">
          <li v-for="example in visibleExamples" :key="example.id">
            <div class="example-card-top">
              <span class="empty-icon"><component :is="exampleIcons[example.id] ?? GitFork" :size="21" aria-hidden="true" /></span>
              <span class="example-level" :data-level="example.difficulty">{{ difficultyLabels[example.difficulty] }}</span>
            </div>
            <h3>{{ example.name }}</h3>
            <p>{{ example.description }}</p>
            <ul class="example-topics" aria-label="Temas">
              <li v-if="example.kind">{{ exerciseLabels[example.kind] }}</li>
              <li v-for="key in example.topics" :key="key">{{ topicLabels[key] }}</li>
            </ul>
            <button type="button" class="button" :disabled="busy" :aria-label="'Abrir copia de ' + example.name"
              @click="run(() => saveNew(example.create()))">Abrir como copia <ArrowRight :size="15" /></button>
          </li>
        </ul>
      </section>
      <p class="privacy"><ShieldCheck :size="15" /> Los proyectos se guardan en este navegador.</p>
    </main>
    <dialog ref="dialog" class="dialog" aria-labelledby="project-dialog-title">
      <form @submit.prevent="apply">
        <h2 id="project-dialog-title">{{ dialogTitle[action] }}</h2>
        <p v-if="action === 'delete'">¿Eliminar «{{ selected?.project.name }}» de este navegador?</p>
        <p v-else-if="action === 'conflict'">Ya existe un proyecto con el mismo identificador que «{{ incoming?.project.name }}».</p>
        <label v-else class="field">{{ es.name }}<input ref="titleInput" v-model="title" maxlength="120" required /></label>
        <div class="dialog-actions">
          <button type="button" class="button" @click="dialog?.close()">Cancelar</button>
          <template v-if="action === 'conflict'">
            <button type="button" class="button danger" @click="resolveConflict(true)">Reemplazar</button>
            <button type="button" class="button primary" @click="resolveConflict(false)">Importar como copia</button>
          </template>
          <button v-else type="submit" class="button" :class="action === 'delete' ? 'danger' : 'primary'">{{ action === 'delete' ? es.delete : 'Guardar' }}</button>
        </div>
      </form>
    </dialog>
  </div>
</template>
