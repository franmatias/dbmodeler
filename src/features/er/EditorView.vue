
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import { ArrowLeft, ChevronDown, ChevronUp, Database, Diamond, Download, ImageDown, Plus, Redo2, RotateCcw, Save, Square, Tag, Trash2, Undo2 } from 'lucide-vue-next'
import LayoutPicker from '../../components/LayoutPicker.vue'
import type { LayoutAlgorithm } from '../../domain/layout'
import ThemePicker from '../../components/ThemePicker.vue'
import { createAttribute, filename, MAX_NOTES, newId, type Attribute, type Diagram, type DiagramAppearance, type ProjectFile, type Relationship, type RelationshipEnd, type Specialization } from '../../domain/model/project'
import { es } from '../../i18n/es'
import { download } from '../../services/download'
import { readProjectState } from '../../services/storage'
import { useProjectStore } from '../../stores/project'
import AttributeFields from './AttributeFields.vue'
import ChenCanvas from './ChenCanvas.vue'
import DiagramSettings from './DiagramSettings.vue'
import QuickHelp from './QuickHelp.vue'
import { displaysExactCardinalities, getAttributeNodes, getNodes, type Point } from './diagram'
import type { layoutChen } from './layout'

const props = defineProps<{ id: string }>()
const route = useRoute()
const store = useProjectStore()
const selection = ref<string[]>([])
const attributeSelection = ref<string>()
const tool = ref<'select' | 'relation' | 'pan'>('select')
const source = ref<string>()
const notice = ref('')
const error = ref('')
const loading = ref(true)
const collapsed = ref(false)
const diagramId = ref<string>()
const canvas = ref<InstanceType<typeof ChenCanvas>>()
const nameField = ref<HTMLInputElement>()
const restoreDialog = ref<HTMLDialogElement>()
const imageDialog = ref<HTMLDialogElement>()
const savingCheckpoint = ref(false)
const downloadingImage = ref(false)
const arranging = ref(false)
let layoutWorker: Worker | undefined
const endIndex = ref<0 | 1>(0)
const active = computed(() => store.active)
const diagram = computed(() => active.value?.diagrams.find((item) => item.id === diagramId.value) ?? active.value?.diagrams[0])
const er = computed(() => active.value?.models.er)
const hasDiagramContent = computed(() => !!(er.value?.entities.length || diagram.value?.notes?.length))
const entity = computed(() => er.value?.entities.find(({ id }) => selection.value.length === 1 && id === selection.value[0]))
const relation = computed(() => er.value?.relationships.find(({ id }) => selection.value.length === 1 && id === selection.value[0]))
const item = computed(() => entity.value ?? relation.value)
const note = computed(() => diagram.value?.notes?.find(({ id }) => selection.value.length === 1 && id === selection.value[0]))
const selectedEnd = computed(() => relation.value?.ends[endIndex.value])
const hasExactConstraints = computed(() => relation.value ? displaysExactCardinalities(relation.value) : false)
watch(() => relation.value?.id, () => { endIndex.value = 0 })
const nameOf = (id: string) => er.value?.entities.find((entity) => entity.id === id)?.name ?? ''
const connectionHint = computed(() => source.value ? `Selecciona el segundo extremo de «${nameOf(source.value)}».` : 'Selecciona la primera entidad de la relación.')

function fitOnSmallScreen() {
  if (matchMedia('(max-width: 800px)').matches) void nextTick(() => canvas.value?.fit())
}

watch(() => props.id, (id, _, invalidate) => {
  let current = true
  invalidate(() => { current = false })
  store.open(undefined)
  loading.value = true
  error.value = ''
  selection.value = []
  diagramId.value = undefined
  void readProjectState(id).then((record) => {
    if (!current) return
    store.open(record?.document, record?.checkpoint)
    inspectProblem(route.query.element)
    if (!record) error.value = 'El proyecto no está guardado en este navegador.'
  }).catch(() => { if (current) error.value = 'No se pudo abrir el proyecto.' })
    .finally(() => {
      if (!current) return
      loading.value = false
      const viewport = diagram.value?.viewport
      if (viewport?.x === 0 && viewport.y === 0 && viewport.zoom === 1 && hasDiagramContent.value) {
        void nextTick(() => canvas.value?.fit())
      }
    })
}, { immediate: true })
watch(diagramId, () => { choose(); chooseTool('select') })
watch(() => route.query.element, inspectProblem)

function inspectProblem(id: unknown) {
  if (typeof id !== 'string' || !active.value || !diagram.value) return
  const nodes = getNodes(active.value, diagram.value)
  if (nodes.some((node) => node.id === id)) choose(id)
  else {
    const attribute = getAttributeNodes(nodes, diagram.value).find(({ item }) => item.id === id)
    if (attribute) inspectAttribute(attribute.ownerId, id)
  }
}

function currentDiagram(draft: ProjectFile) {
  return draft.diagrams.find(({ id }) => id === diagram.value?.id) ?? draft.diagrams[0]
}

function chooseTool(value: typeof tool.value) {
  canvas.value?.cancel()
  tool.value = value
  source.value = undefined
  notice.value = value === 'relation' ? connectionHint.value : ''
}

function togglePan() { chooseTool(tool.value === 'pan' ? 'select' : 'pan') }

function choose(id?: string, toggle = false) {
  attributeSelection.value = undefined
  selection.value = !id ? [] : !toggle ? [id] : selection.value.includes(id)
    ? selection.value.filter((selected) => selected !== id) : [...selection.value, id]
  if (id) collapsed.value = false
}

async function rename(id: string) {
  choose(id)
  await nextTick()
  nameField.value?.focus()
  nameField.value?.select()
}

function bounded(value: number) { return Math.max(-100000, Math.min(100000, value)) }

function newEntity(parentId?: string) {
  if (!er.value || !diagram.value) return
  if (er.value.entities.length >= 500) { notice.value = 'El modelo admite un máximo de 500 entidades.'; return }
  const id = newId()
  const existing = active.value ? getNodes(active.value, diagram.value) : []
  const parent = existing.find(({ id }) => id === parentId)
  const position = parent ?? canvas.value?.center() ?? { x: 180, y: 180 }
  const names = new Set(er.value.entities.map(({ name }) => name))
  let number = er.value.entities.length + 1
  const prefix = parent ? 'Subtipo' : 'Entidad'
  while (names.has(`${prefix} ${number}`)) number++
  const title = `${prefix} ${number}`
  store.edit((draft) => {
    draft.models.er.entities.push({ id, name: title, weak: false, attributes: [] })
    const hierarchy = draft.models.er.entities.find(({ id }) => id === parentId)?.specialization
    hierarchy?.subtypes.push(id)
    const nodes = currentDiagram(draft).nodes
    let slot = 0
    const at = (index: number) => ({
      x: Math.round(position.x + (index % 2 ? 172 : -172)),
      y: Math.round(position.y + (parent ? 175 : 0) + Math.floor(index / 2) * 145),
    })
    let candidate = at(slot)
    while (existing.some(({ x, y }) => Math.abs(x - candidate.x) < 180 && Math.abs(y - candidate.y) < 90)) {
      candidate = at(++slot)
    }
    nodes.push({ elementId: id, x: bounded(candidate.x), y: bounded(candidate.y) })
  })
  chooseTool('select')
  notice.value = `Entidad creada: ${title}.`
  void rename(id)
  fitOnSmallScreen()
}

function addNote() {
  if (!diagram.value || (diagram.value.notes?.length ?? 0) >= MAX_NOTES) return
  const id = newId()
  const center = canvas.value?.center() ?? { x: 180, y: 180 }
  const occupied = [...(active.value ? getNodes(active.value, diagram.value) : []), ...(diagram.value.notes ?? [])]
  let y = center.y - 115
  while (occupied.some((item) => Math.abs(item.x - center.x) < 175 && Math.abs(item.y - y) < 50)) y += 52
  store.edit((draft) => {
    (currentDiagram(draft).notes ??= []).push({ id, text: 'Nueva etiqueta', x: bounded(Math.round(center.x)), y: bounded(Math.round(y)) })
  })
  chooseTool('select')
  void rename(id)
  fitOnSmallScreen()
}

function connect(target: string) {
  if (!er.value?.entities.some(({ id }) => id === target) || !active.value || !diagram.value) return
  const from = source.value
  if (!from) { source.value = target; notice.value = connectionHint.value; return }
  createRelationship(from, target)
}

function createRelationship(from: string, target: string) {
  if (!er.value || !active.value || !diagram.value) return
  if (er.value.relationships.length >= 1000) { chooseTool('select'); notice.value = 'El modelo admite un máximo de 1000 relaciones.'; return }
  const nodes = getNodes(active.value, diagram.value)
  const a = nodes.find(({ id }) => id === from)
  const b = nodes.find(({ id }) => id === target)
  if (!a || !b) return
  const id = newId()
  const count = er.value.relationships.filter(({ ends }) =>
    ends.every(({ entityId }) => entityId === from || entityId === target)
    && ends.some(({ entityId }) => entityId === from) && ends.some(({ entityId }) => entityId === target)).length
  store.edit((draft) => {
    const relation: Relationship = { id, name: `Relación ${draft.models.er.relationships.length + 1}`, attributes: [],
      ends: [{ entityId: from, min: 0, max: 'N' }, { entityId: target, min: 1, max: 1 }] }
    draft.models.er.relationships.push(relation)
    currentDiagram(draft).nodes.push({ elementId: id, x: bounded((a.x + b.x) / 2 + (from === target ? 240 : 0)),
      y: bounded((a.y + b.y) / 2 + count * 92) })
  })
  chooseTool('select')
  notice.value = 'Relación creada. Puedes ajustar sus cardinalidades y roles.'
  void rename(id)
  fitOnSmallScreen()
}

function move(positions: Record<string, Point>) {
  store.edit((draft) => {
    const view = currentDiagram(draft)
    for (const [id, point] of Object.entries(positions)) {
      const position = { x: bounded(point.x), y: bounded(point.y) }
      const existing = view.notes?.find((note) => note.id === id) ?? view.nodes.find(({ elementId }) => elementId === id)
      if (existing) Object.assign(existing, position)
      else view.nodes.push({ elementId: id, ...position })
    }
  })
}

function moveAttribute(id: string, offset: Point) {
  store.edit((draft) => {
    const offsets = currentDiagram(draft).attributeOffsets ??= []
    const position = { x: bounded(offset.x), y: bounded(offset.y) }
    const existing = offsets.find(({ elementId }) => elementId === id)
    if (existing) Object.assign(existing, position)
    else offsets.push({ elementId: id, ...position })
  })
}

function updateViewport(viewport: Diagram['viewport']) {
  store.edit((draft) => {
    currentDiagram(draft).viewport = { ...viewport,
      x: Math.max(-100000, Math.min(100000, viewport.x)), y: Math.max(-100000, Math.min(100000, viewport.y)) }
  }, false)
}

function remove() {
  if (!selection.value.length) return
  if (attributeSelection.value) { removeAttribute(attributeSelection.value); return }
  const ids = new Set(selection.value)
  store.edit((draft) => {
    const model = draft.models.er
    for (const relation of model.relationships) {
      if (relation.ends.some(({ entityId }) => ids.has(entityId))) ids.add(relation.id)
    }
    const attributes = new Set([...model.entities, ...model.relationships]
      .filter(({ id }) => ids.has(id)).flatMap(({ attributes }) => attributes.flatMap(attributeIds)))
    model.entities = model.entities.filter(({ id }) => !ids.has(id))
    for (const entity of model.entities) {
      if (entity.identifyingRelationshipId && ids.has(entity.identifyingRelationshipId)) delete entity.identifyingRelationshipId
      if (entity.specialization) entity.specialization.subtypes = entity.specialization.subtypes.filter((id) => !ids.has(id))
    }
    model.relationships = model.relationships.filter(({ id }) => !ids.has(id))
    for (const diagram of draft.diagrams) {
      diagram.nodes = diagram.nodes.filter(({ elementId }) => !ids.has(elementId))
      diagram.edges = diagram.edges.filter(({ elementId }) => !ids.has(elementId))
      if (diagram.attributeOffsets) diagram.attributeOffsets = diagram.attributeOffsets.filter(({ elementId }) => !attributes.has(elementId))
    }
    const view = currentDiagram(draft)
    if (view.notes) view.notes = view.notes.filter(({ id }) => !ids.has(id))
  })
  choose()
  chooseTool('select')
  notice.value = 'Selección eliminada. Puedes deshacer la acción.'
}

function updateElement(patch: { name?: string; type?: 'regular' | 'weak' | 'supertype' }) {
  const noteId = note.value?.id
  const id = item.value?.id
  store.edit((draft) => {
    if (noteId && patch.name) {
      const note = currentDiagram(draft).notes?.find(({ id }) => id === noteId)
      if (note) note.text = patch.name
      return
    }
    const model = draft.models.er
    const found = [...model.entities, ...model.relationships].find((item) => item.id === id)
    if (found) {
      if (patch.name) found.name = patch.name
      if (patch.type && 'weak' in found) {
        found.weak = patch.type === 'weak'
        if (patch.type === 'supertype') found.specialization ??= { kind: 'disjoint', total: false, subtypes: [] }
        else delete found.specialization
        if (!found.weak && found.identifyingRelationshipId) {
          const relationship = model.relationships.find(({ id }) => id === found.identifyingRelationshipId)
          if (relationship) relationship.identifying = false
          delete found.identifyingRelationshipId
        }
      }
    }
  })
}

function editSpecialization(patch: Partial<Specialization>) {
  const target = entity.value?.id
  store.edit((draft) => {
    const value = draft.models.er.entities.find(({ id }) => id === target)?.specialization
    if (value) Object.assign(value, patch)
  })
}

function editRelation(update: (value: Relationship, draft: ProjectFile) => void) {
  const target = relation.value?.id
  store.edit((draft) => {
    const found = draft.models.er.relationships.find(({ id }) => id === target)
    if (found) update(found, draft)
  })
}

function setIdentifying(event: Event) {
  const field = event.target as HTMLInputElement
  const checked = field.checked
  const rel = relation.value
  if (!rel || !er.value) return
  const weak = er.value.entities.filter((entity) => entity.weak && rel.ends.some(({ entityId }) => entityId === entity.id))
  if (checked && (weak.length !== 1 || rel.ends[0].entityId === rel.ends[1].entityId
    || (weak[0].identifyingRelationshipId && weak[0].identifyingRelationshipId !== rel.id))) {
    field.checked = false
    notice.value = 'La identificación requiere una entidad débil sin otra relación de identificación y una entidad propietaria.'
    return
  }
  editRelation((found, draft) => {
    found.identifying = checked
    for (const entity of draft.models.er.entities) {
      if (entity.identifyingRelationshipId === found.id) delete entity.identifyingRelationshipId
      if (checked && entity.id === weak[0].id) entity.identifyingRelationshipId = found.id
    }
  })
}

function setExact(checked: boolean) {
  editRelation((found) => {
    found.exactConstraints = checked
    if (!checked) for (const end of found.ends) {
      if ((end.min ?? 0) > 1) end.min = 1
      if (typeof end.max === 'number' && end.max > 1) end.max = 'N'
    }
  })
}

function cardinality(key: 'min' | 'max', event: Event) {
  const field = event.target as HTMLInputElement | HTMLSelectElement
  const current = selectedEnd.value
  if (!current) return
  const raw = field.value.trim().toUpperCase()
  const value = !raw ? null : key === 'max' && raw === 'N' ? 'N' : Number(raw)
  const next = { ...current, [key]: value } as RelationshipEnd
  if ((typeof value === 'number' && (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < (key === 'min' ? 0 : 1)))
    || (typeof next.max === 'number' && next.min !== null && next.min > next.max)) {
    field.value = current[key] === null ? '' : String(current[key])
    notice.value = 'Introduce cardinalidades enteras con un mínimo que no supere el máximo.'
    return
  }
  field.value = value === null ? '' : String(value)
  editRelation((found) => { found.ends[endIndex.value] = next })
}

function attributeIds(attribute: Attribute): string[] {
  return [attribute.id, ...(attribute.children ?? []).flatMap(attributeIds)]
}

function findGroup(group: Attribute[], id: string): Attribute[] | undefined {
  if (group.some((attribute) => attribute.id === id)) return group
  for (const attr of group) {
    const found = findGroup(attr.children ?? [], id)
    if (found) return found
  }
}

function editAttributes(update: (group: Attribute[], draft: ProjectFile) => void) {
  const id = item.value?.id
  store.edit((draft) => {
    const { entities, relationships } = draft.models.er
    const owner = [...entities, ...relationships].find((item) => item.id === id)
    if (owner) update(owner.attributes, draft)
  })
}

function addAttribute(parent?: string) {
  editAttributes((group) => {
    const owner = parent ? findGroup(group, parent)?.find((item) => item.id === parent) : undefined
    const destination = owner ? (owner.children ??= []) : group
    if (destination.length >= 100) { notice.value = 'El grupo admite un máximo de 100 atributos.'; return }
    const attribute = createAttribute(`atributo_${destination.length + 1}`)
    destination.push(attribute)
    attributeSelection.value = attribute.id
  })
}

function changeAttribute(id: string, patch: Partial<Attribute>) {
  editAttributes((group) => {
    const attribute = findGroup(group, id)?.find((item) => item.id === id)
    if (attribute) Object.assign(attribute, patch)
  })
}

function removeAttribute(id: string) {
  editAttributes((group, draft) => {
    const found = findGroup(group, id)
    if (!found) return
    const [attribute] = found.splice(found.findIndex((item) => item.id === id), 1)
    const ids = new Set(attributeIds(attribute))
    for (const diagram of draft.diagrams) {
      if (diagram.attributeOffsets) diagram.attributeOffsets = diagram.attributeOffsets.filter(({ elementId }) => !ids.has(elementId))
    }
    if (attributeSelection.value && ids.has(attributeSelection.value)) attributeSelection.value = undefined
  })
}
function inspectAttribute(id: string, attribute: string) { choose(id); attributeSelection.value = attribute }

function history(redo = false) {
  if (redo) store.redo()
  else store.undo()
  if (!active.value || !diagram.value) return
  const visible = new Set([...getNodes(active.value, diagram.value), ...(diagram.value.notes ?? [])].map(({ id }) => id))
  selection.value = selection.value.filter((id) => visible.has(id))
  if (attributeSelection.value && !findGroup(item.value?.attributes ?? [], attributeSelection.value)) attributeSelection.value = undefined
  notice.value = redo ? 'Acción rehecha.' : 'Acción deshecha.'
}

function exportJson() {
  if (!active.value) return
  const content = JSON.stringify(active.value, null, 2)
  download(new Blob([content], { type: 'application/vnd.dbmodeler+json' }), filename(active.value.project.name) + '.dbm.json')
}

async function save() {
  if (!active.value || savingCheckpoint.value) return
  savingCheckpoint.value = true
  try {
    await store.saveCheckpoint()
    notice.value = 'Se guardó un punto de restauración.'
  } catch {
    notice.value = 'No se pudo guardar el punto de restauración.'
  } finally { savingCheckpoint.value = false }
}

function restoreSaved() {
  restoreDialog.value?.close()
  store.restoreCheckpoint()
  choose()
  chooseTool('select')
  notice.value = 'Se restauró el último guardado manual. Puedes deshacer la restauración.'
}

async function downloadImage(format: 'png' | 'svg') {
  const scene = canvas.value?.scene
  const name = active.value?.project.name
  if (!scene || !name || downloadingImage.value) return
  imageDialog.value?.close()
  downloadingImage.value = true
  try {
    const { exportImage } = await import('./exportImage')
    await exportImage(scene, filename(name), format)
  } catch {
    notice.value = 'No se pudo generar la imagen del diagrama.'
  } finally { downloadingImage.value = false }
}

function autoArrange(algorithm: LayoutAlgorithm) {
  const project = active.value
  const view = diagram.value
  if (!project || !view || !er.value?.entities.length || layoutWorker) return
  arranging.value = true
  notice.value = 'Organizando el diagrama…'
  try {
    const worker = new Worker(new URL('./layout.worker.ts', import.meta.url), { type: 'module' })
    layoutWorker = worker
    const finish = (result: Awaited<ReturnType<typeof layoutChen>> | null) => {
      worker.terminate()
      if (layoutWorker !== worker) return
      layoutWorker = undefined
      arranging.value = false
      if (active.value?.project.id !== project.project.id || diagram.value?.id !== view.id) { notice.value = ''; return }
      if (!result) { notice.value = 'No se pudo organizar el diagrama.'; return }
      const current = diagram.value
      const modelChanged = JSON.stringify(active.value.models.er) !== JSON.stringify(project.models.er)
      const geometryChanged = JSON.stringify([current.nodes, current.attributeOffsets, current.notes]) !==
        JSON.stringify([view.nodes, view.attributeOffsets, view.notes])
      if (modelChanged || geometryChanged) { notice.value = 'El diagrama ha cambiado. Pulsa Organizar para volver a calcularlo.'; return }
      canvas.value?.cancel()
      store.edit((draft) => {
        const target = currentDiagram(draft)
        const notes = new Set(target.notes?.map(({ id }) => id))
        const positions = new Map(result.positions.map((position) => [position.elementId, position]))
        target.nodes = result.positions.filter(({ elementId }) => !notes.has(elementId))
        target.notes?.forEach((note) => {
          const position = positions.get(note.id)
          if (position) Object.assign(note, { x: position.x, y: position.y })
        })
        target.attributeOffsets = result.attributeOffsets
        target.layout = result.layout
      })
      void nextTick(() => canvas.value?.fit())
      notice.value = 'Se organizó y ajustó el diagrama. Puedes deshacer la organización.'
    }
    worker.onmessage = (event) => finish(event.data)
    worker.onerror = () => finish(null)
    worker.postMessage({ project, diagram: view, algorithm })
  } catch {
    layoutWorker?.terminate()
    layoutWorker = undefined
    arranging.value = false
    notice.value = 'No se pudo organizar el diagrama.'
  }
}

function setAppearance(appearance?: DiagramAppearance) {
  store.edit((draft) => {
    const view = currentDiagram(draft)
    if (appearance) view.appearance = appearance
    else delete view.appearance
  })
}

function shortcuts(event: KeyboardEvent) {
  if (!active.value || event.defaultPrevented) return
  const mod = event.ctrlKey || event.metaKey
  const key = event.key.toLowerCase()
  if (mod && key === 's') { event.preventDefault(); void save(); return }
  if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return
  if (mod && (key === 'z' || key === 'y')) {
    event.preventDefault()
    if (key === 'y' || event.shiftKey ? store.canRedo : store.canUndo) history(key === 'y' || event.shiftKey)
    return
  }
  if (!diagram.value || mod && key !== 'a') return
  if (key === 'h') { event.preventDefault(); togglePan(); return }
  const nodes = getNodes(active.value, diagram.value)
  const selectables = [...nodes, ...(diagram.value.notes ?? [])]
  if (mod && key === 'a') { event.preventDefault(); attributeSelection.value = undefined; selection.value = selectables.map(({ id }) => id); return }
  if (key === 'escape') {
    if (canvas.value?.cancel()) return
    if (tool.value !== 'select') chooseTool('select')
    else choose()
  }
  if (key === 'f2' && selection.value.length === 1) { event.preventDefault(); void rename(selection.value[0]) }
  if (key === 'delete' || key === 'backspace') { event.preventDefault(); remove() }
  if (key === '+' || key === '=') canvas.value?.zoom(1.2)
  if (key === '-') canvas.value?.zoom(1 / 1.2)
  if (key === '0') canvas.value?.reset()
  const arrows: Record<string, Point> = { arrowleft: { x: -1, y: 0 }, arrowright: { x: 1, y: 0 },
    arrowup: { x: 0, y: -1 }, arrowdown: { x: 0, y: 1 } }
  if (arrows[key] && tool.value === 'pan') {
    event.preventDefault()
    const { x, y } = arrows[key]
    canvas.value?.panBy(-x * 70, -y * 70)
    return
  }
  if (arrows[key] && selection.value.length) {
    event.preventDefault()
    const { x, y } = arrows[key]
    const step = event.shiftKey ? 10 : 1
    if (attributeSelection.value) {
      const attribute = getAttributeNodes(nodes, diagram.value).find(({ item }) => item.id === attributeSelection.value)
      if (attribute) moveAttribute(attribute.item.id, { x: attribute.x - attribute.from.x + x * step, y: attribute.y - attribute.from.y + y * step })
      return
    }
    move(Object.fromEntries(selectables.filter(({ id }) => selection.value.includes(id)).map((node) =>
      [node.id, { x: node.x + x * step, y: node.y + y * step }])))
  }
}

function visibility() { if (document.visibilityState === 'hidden') void store.flush() }
function beforeUnload(event: BeforeUnloadEvent) {
  if (store.status !== 'saved') { event.preventDefault(); event.returnValue = true }
}
onBeforeRouteLeave(async () => { await store.flush(); return store.status !== 'error' })
onMounted(() => {
  window.addEventListener('keydown', shortcuts)
  window.addEventListener('beforeunload', beforeUnload)
  document.addEventListener('visibilitychange', visibility)
})
onBeforeUnmount(() => {
  layoutWorker?.terminate()
  layoutWorker = undefined
  window.removeEventListener('keydown', shortcuts)
  window.removeEventListener('beforeunload', beforeUnload)
  document.removeEventListener('visibilitychange', visibility)
})
</script>

<template>
  <div class="editor-page">
    <header class="topbar">
      <div class="editor-identity">
        <RouterLink class="icon-button back" to="/projects" aria-label="Mis proyectos" title="Mis proyectos"><ArrowLeft :size="19" /></RouterLink>
        <span class="brand-icon"><Database :size="17" /></span>
        <h1>{{ active?.project.name ?? 'DBModeler' }}</h1>
        <span v-if="active" class="save-state" :data-state="store.status" role="status"><i />{{ es[store.status] }}</span>
      </div>
      <div class="actions">
        <button v-if="store.status === 'error'" type="button" class="button small" @click="store.flush()">Reintentar</button>
        <button v-if="active" type="button" class="button export-button" :aria-label="es.export" @click="exportJson"><Download :size="16" /><span>{{ es.export }}</span></button>
        <QuickHelp />
        <ThemePicker />
        <DiagramSettings v-if="diagram" :appearance="diagram.appearance" @apply="setAppearance" />
      </div>
    </header>
    <main v-if="active && diagram && er" class="editor-main">
      <nav class="model-tabs" aria-label="Vistas del modelo">
        <RouterLink :to="{ name: 'er', params: { id } }">Entidad–relación</RouterLink>
        <RouterLink :to="{ name: 'relational', params: { id } }">Relacional</RouterLink>
        <RouterLink :to="{ name: 'sql', params: { id } }">SQL</RouterLink>
      </nav>
      <div class="editor-bar">
        <nav class="diagram-tools" aria-label="Herramientas del diagrama">
          <button type="button" class="button" aria-label="Añadir entidad" @click="newEntity()"><Square :size="16" /> Entidad</button>
          <button type="button" class="button" aria-label="Añadir etiqueta" @click="addNote"><Tag :size="16" /> Etiqueta</button>
          <button type="button" class="button delete-tool" :disabled="!selection.length" aria-label="Borrar selección" @click="remove"><Trash2 :size="16" /> Borrar</button>
          <button type="button" class="button" :disabled="!store.canUndo" @click="history()"><Undo2 :size="16" /> {{ es.undo }}</button>
          <button type="button" class="button" :disabled="!store.canRedo" @click="history(true)"><Redo2 :size="16" /> {{ es.redo }}</button>
          <label class="connect-control" title="Selecciona las dos entidades que quieres conectar">
            <input type="checkbox" role="switch" :disabled="er.entities.length < 2" :checked="tool === 'relation'"
              @change="chooseTool(($event.target as HTMLInputElement).checked ? 'relation' : 'select')" />
            <span>Conectar</span>
          </label>
        </nav>
        <div class="diagram-tools document-tools" role="group" aria-label="Acciones del diagrama">
          <button type="button" class="button" :disabled="savingCheckpoint" @click="save"><Save :size="16" /> Guardar</button>
          <button type="button" class="button" :disabled="!store.checkpoint || savingCheckpoint"
            :title="store.checkpoint ? 'Recuperar el último guardado manual' : 'Pulsa Guardar para crear un punto de restauración'"
            @click="restoreDialog?.showModal()"><RotateCcw :size="16" /> Restaurar</button>
          <button type="button" class="button" aria-haspopup="dialog" :disabled="!hasDiagramContent || downloadingImage" @click="imageDialog?.showModal()"><ImageDown :size="16" /> Descargar imagen</button>
          <LayoutPicker :disabled="!er.entities.length || arranging" @arrange="autoArrange" />
        </div>
        <label v-if="active.diagrams.length > 1" class="diagram-picker">Diagrama
          <select :value="diagram.id" @change="diagramId = ($event.target as HTMLSelectElement).value">
            <option v-for="view in active.diagrams" :key="view.id" :value="view.id">{{ view.name }}</option>
          </select>
        </label>
      </div>
      <div class="editor-layout" :class="{ 'properties-collapsed': collapsed }">
        <ChenCanvas ref="canvas" :project="active" :diagram="diagram" :selection="selection" :tool="tool" :source="source"
          :selected-attribute="attributeSelection" @select="choose" @area="attributeSelection = undefined; selection = $event"
          @activate="rename" @connect="connect" @move="move" @viewport="updateViewport"
          @inspect-attribute="inspectAttribute" @move-attribute="moveAttribute" @toggle-pan="togglePan">
          <span class="empty-icon"><Square :size="25" /></span>
          <h2>{{ es.empty }}</h2>
          <p>Identifica qué objetos quieres representar y qué datos describen a cada uno.</p>
          <button type="button" class="button primary" @click="newEntity()"><Plus :size="16" /> Crear entidad</button>
        </ChenCanvas>
        <aside class="properties" aria-label="Propiedades del elemento">
          <button type="button" class="properties-heading" :aria-expanded="!collapsed" @click="collapsed = !collapsed">{{ es.properties }}
            <ChevronDown v-if="collapsed" :size="17" /><ChevronUp v-else :size="17" />
          </button>
          <div v-show="!collapsed" class="properties-body">
            <template v-if="item || note">
              <p class="selection-kind"><Tag v-if="note" :size="14" /><Diamond v-else-if="relation" :size="14" /><Square v-else :size="14" /> {{ note ? 'Etiqueta' : relation ? es.relation : es.entity }}</p>
              <label class="field">{{ note ? 'Texto de la etiqueta' : es.name }}<input :key="item?.id ?? note?.id" ref="nameField" :value="item?.name ?? note?.text" maxlength="120"
                @change="(event) => {
                  const input = event.target as HTMLInputElement
                  if (input.value.trim()) updateElement({ name: input.value.trim() })
                  else input.value = item?.name ?? note?.text ?? ''
                }" @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
                @keydown.esc.stop="(event) => { (event.target as HTMLInputElement).value = item?.name ?? note?.text ?? ''; (event.target as HTMLInputElement).blur() }" /></label>
              <template v-if="entity">
                <label class="field">Tipo de entidad
                  <select :value="entity.specialization ? 'supertype' : entity.weak ? 'weak' : 'regular'"
                    @change="updateElement({ type: ($event.target as HTMLSelectElement).value as 'regular' | 'weak' | 'supertype' })">
                    <option value="regular">Regular</option><option value="weak">Débil</option><option value="supertype">Supertipo</option>
                  </select>
                </label>
                <div v-if="entity.specialization" class="property-section">
                  <label class="field">Especialización
                    <select :value="entity.specialization.kind"
                      @change="editSpecialization({ kind: ($event.target as HTMLSelectElement).value as Specialization['kind'] })">
                      <option value="disjoint">Disjunta</option><option value="overlapping">Solapada</option>
                    </select>
                  </label>
                  <label class="check"><input type="checkbox" :checked="entity.specialization.total"
                    @change="editSpecialization({ total: ($event.target as HTMLInputElement).checked })" /> Especialización total</label>
                  <button type="button" class="button wide" @click="newEntity(entity.id)">Añadir subtipo <Plus :size="15" /></button>
                  <ul v-if="entity.specialization.subtypes.length" class="subtype-list">
                    <li v-for="subtype in entity.specialization.subtypes" :key="subtype">
                      <button type="button" class="subtype-link" @click="choose(subtype)">{{ nameOf(subtype) }}</button>
                      <button type="button" class="icon-button" :aria-label="`Desvincular ${nameOf(subtype)}`"
                        @click="editSpecialization({ subtypes: entity.specialization.subtypes.filter((id) => id !== subtype) })"><Trash2 :size="14" /></button>
                    </li>
                  </ul>
                </div>
              </template>
              <template v-if="relation && selectedEnd">
                <label class="check"><input type="checkbox" :checked="relation.identifying" @change="setIdentifying" /> Relación de identificación</label>
                <div class="property-section">
                  <label class="connect-control">
                    <input type="checkbox" role="switch" :checked="hasExactConstraints" @change="setExact(($event.target as HTMLInputElement).checked)" />
                    <span>Restricciones exactas</span>
                  </label>
                  <label class="field">Cardinalidades para <select v-model.number="endIndex">
                    <option v-for="(end, index) in relation.ends" :key="index" :value="index">{{ nameOf(end.entityId) }} · {{ index ? 'Destino' : 'Origen' }}</option>
                  </select></label>
                  <div :key="endIndex" class="field-pair">
                    <label class="field">Cardinalidad mínima
                      <input v-if="hasExactConstraints" type="number" min="0" step="1" :value="selectedEnd.min" @change="cardinality('min', $event)" />
                      <select v-else :value="selectedEnd.min ?? ''" @change="cardinality('min', $event)">
                        <option value="">Sin especificar</option><option value="0">Opcional</option><option value="1">Obligatoria</option>
                      </select>
                    </label>
                    <label class="field">Cardinalidad máxima
                      <input v-if="hasExactConstraints" :value="selectedEnd.max" placeholder="Número o N" @change="cardinality('max', $event)" />
                      <select v-else :value="selectedEnd.max ?? ''" @change="cardinality('max', $event)">
                        <option value="">Sin especificar</option><option value="1">Una</option><option value="N">Muchas</option>
                      </select>
                    </label>
                  </div>
                  <label class="field">Rol<input :key="endIndex" :value="selectedEnd.role ?? ''" maxlength="120" @change="(event) => editRelation((item) => { item.ends[endIndex].role = (event.target as HTMLInputElement).value.trim() || undefined })" /></label>
                </div>
              </template>
              <div v-if="item" class="property-section">
                <button type="button" class="button wide add-attribute" @click="addAttribute()">Añadir atributo <Plus :size="16" /></button>
                <AttributeFields v-for="attribute in item.attributes" :key="attribute.id" :attribute="attribute" :selected="attributeSelection"
                  @change="changeAttribute" @add="addAttribute" @remove="removeAttribute" />
                <button v-if="entity" type="button" class="button wide" @click="createRelationship(entity.id, entity.id)">
                  Añadir relación reflexiva <Plus :size="15" />
                </button>
              </div>
            </template>
            <p v-else-if="selection.length" class="muted">{{ selection.length }} elementos seleccionados. Puedes moverlos juntos o eliminar la selección.</p>
            <p v-else class="muted">Selecciona una entidad o una relación para editar su nombre, atributos y cardinalidades.</p>
          </div>
        </aside>
      </div>
      <footer class="editor-footer">
        <span role="status">{{ tool === 'relation' ? connectionHint : tool === 'pan' ? 'Arrastra para recorrer el diagrama · Esc para volver a seleccionar' : notice || 'Rueda para acercar · Mano para desplazar' }}</span>
        <span>{{ er.entities.length }} entidades · {{ er.relationships.length }} relaciones</span>
      </footer>
      <dialog ref="restoreDialog" class="dialog" aria-labelledby="restore-title">
        <form @submit.prevent="restoreSaved">
          <h2 id="restore-title">Restaurar el diagrama</h2>
          <p>Recupera el último guardado manual de este proyecto. Puedes deshacer la restauración.</p>
          <div class="dialog-actions">
            <button type="button" class="button" @click="restoreDialog?.close()">Cancelar</button>
            <button type="submit" class="button primary">Restaurar guardado</button>
          </div>
        </form>
      </dialog>
      <dialog ref="imageDialog" class="dialog" aria-labelledby="image-title">
        <h2 id="image-title">Descargar imagen</h2>
        <p>Elige PNG para una imagen de píxeles o SVG para una imagen vectorial.</p>
        <div class="dialog-actions">
          <button type="button" class="button" @click="imageDialog?.close()">Cancelar</button>
          <button type="button" class="button" @click="downloadImage('svg')">Descargar SVG</button>
          <button type="button" class="button primary" @click="downloadImage('png')">Descargar PNG</button>
        </div>
      </dialog>
    </main>
    <main v-else class="project-main">
      <p v-if="loading" role="status">Abriendo proyecto…</p>
      <p v-else class="alert" role="alert">{{ error }}</p>
    </main>
  </div>
</template>
