
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { ArrowLeft, ChevronDown, ChevronUp, Database, Diamond, Download, MousePointer2, Plus, Redo2, Square, Trash2, Undo2 } from 'lucide-vue-next'
import ThemePicker from '../../components/ThemePicker.vue'
import { createAttribute, filename, newId, type Attribute, type Diagram, type ProjectFile, type Relationship } from '../../domain/model/project'
import { es } from '../../i18n/es'
import { download } from '../../services/download'
import { readProject } from '../../services/storage'
import { useProjectStore } from '../../stores/project'
import AttributeFields from './AttributeFields.vue'
import ChenCanvas from './ChenCanvas.vue'
import { getNodes, type Point } from './diagram'

const props = defineProps<{ id: string }>()
const store = useProjectStore()
const selection = ref<string[]>([])
const attributeSelection = ref<string>()
const tool = ref<'select' | 'relation'>('select')
const source = ref<string>()
const notice = ref('')
const error = ref('')
const loading = ref(true)
const collapsed = ref(false)
const diagramId = ref<string>()
const canvas = ref<InstanceType<typeof ChenCanvas>>()
const nameField = ref<HTMLInputElement>()
const active = computed(() => store.active)
const diagram = computed(() => active.value?.diagrams.find((item) => item.id === diagramId.value) ?? active.value?.diagrams[0])
const er = computed(() => active.value?.models.er)
const entity = computed(() => er.value?.entities.find(({ id }) => selection.value.length === 1 && id === selection.value[0]))
const relation = computed(() => er.value?.relationships.find(({ id }) => selection.value.length === 1 && id === selection.value[0]))
const item = computed(() => entity.value ?? relation.value)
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
  void readProject(id).then((document) => {
    if (!current) return
    store.open(document)
    if (!document) error.value = 'El proyecto no está guardado en este navegador.'
  }).catch(() => { if (current) error.value = 'No se pudo abrir el proyecto.' })
    .finally(() => {
      if (!current) return
      loading.value = false
      const viewport = diagram.value?.viewport
      if (viewport?.x === 0 && viewport.y === 0 && viewport.zoom === 1 && er.value?.entities.length) fitOnSmallScreen()
    })
}, { immediate: true })
watch(diagramId, () => { selection.value = []; chooseTool('select') })

function currentDiagram(draft: ProjectFile) {
  return draft.diagrams.find(({ id }) => id === diagram.value?.id) ?? draft.diagrams[0]
}

function chooseTool(value: typeof tool.value) {
  tool.value = value
  source.value = undefined
  notice.value = value === 'relation' ? connectionHint.value : ''
}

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

function newEntity() {
  if (!er.value || !diagram.value) return
  if (er.value.entities.length >= 500) { notice.value = 'El modelo admite un máximo de 500 entidades.'; return }
  const id = newId()
  const position = canvas.value?.center() ?? { x: 180, y: 180 }
  const names = new Set(er.value.entities.map(({ name }) => name))
  let number = er.value.entities.length + 1
  while (names.has(`Entidad ${number}`)) number++
  const title = `Entidad ${number}`
  store.edit((draft) => {
    draft.models.er.entities.push({ id, name: title, weak: false, attributes: [] })
    const nodes = currentDiagram(draft).nodes
    let slot = 0
    const at = (index: number) => ({
      x: Math.round(position.x + (index % 2 ? 172 : -172)),
      y: Math.round(position.y + Math.floor(index / 2) * 145),
    })
    let candidate = at(slot)
    while (nodes.some(({ x, y }) => Math.abs(x - candidate.x) < 180 && Math.abs(y - candidate.y) < 90)) {
      candidate = at(++slot)
    }
    nodes.push({ elementId: id, ...candidate })
  })
  chooseTool('select')
  notice.value = `Entidad creada: ${title}.`
  void rename(id)
  fitOnSmallScreen()
}

function connect(target: string) {
  if (!er.value?.entities.some(({ id }) => id === target) || !active.value || !diagram.value) return
  const from = source.value
  if (!from) { source.value = target; notice.value = connectionHint.value; return }
  if (er.value.relationships.length >= 1000) { notice.value = 'El modelo admite un máximo de 1000 relaciones.'; return }
  const nodes = getNodes(active.value, diagram.value)
  const a = nodes.find(({ id }) => id === from)!
  const b = nodes.find(({ id }) => id === target)!
  const id = newId()
  const count = er.value.relationships.filter(({ ends }) =>
    ends.every(({ entityId }) => entityId === from || entityId === target)
    && ends.some(({ entityId }) => entityId === from) && ends.some(({ entityId }) => entityId === target)).length
  store.edit((draft) => {
    const relation: Relationship = { id, name: `Relación ${draft.models.er.relationships.length + 1}`, attributes: [],
      ends: [{ entityId: from, min: 0, max: 'N' }, { entityId: target, min: 1, max: 1 }] }
    draft.models.er.relationships.push(relation)
    currentDiagram(draft).nodes.push({ elementId: id, x: (a.x + b.x) / 2 + (from === target ? 240 : 0),
      y: (a.y + b.y) / 2 + (count ? count * 92 : 0) })
  })
  chooseTool('select')
  notice.value = 'Relación creada. Puedes ajustar sus cardinalidades y roles.'
  void rename(id)
  fitOnSmallScreen()
}

function move(positions: Record<string, Point>) {
  store.edit((draft) => {
    const nodes = currentDiagram(draft).nodes
    for (const [id, point] of Object.entries(positions)) {
      const position = { x: Math.max(-100000, Math.min(100000, point.x)), y: Math.max(-100000, Math.min(100000, point.y)) }
      const node = nodes.find(({ elementId }) => elementId === id)
      if (node) Object.assign(node, position)
      else nodes.push({ elementId: id, ...position })
    }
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
  const ids = new Set(selection.value)
  store.edit((draft) => {
    const model = draft.models.er
    for (const relation of model.relationships) {
      if (relation.ends.some(({ entityId }) => ids.has(entityId))) ids.add(relation.id)
    }
    model.entities = model.entities.filter(({ id }) => !ids.has(id))
    for (const entity of model.entities) {
      if (entity.identifyingRelationshipId && ids.has(entity.identifyingRelationshipId)) delete entity.identifyingRelationshipId
    }
    model.relationships = model.relationships.filter(({ id }) => !ids.has(id))
    for (const diagram of draft.diagrams) {
      diagram.nodes = diagram.nodes.filter(({ elementId }) => !ids.has(elementId))
      diagram.edges = diagram.edges.filter(({ elementId }) => !ids.has(elementId))
    }
  })
  choose()
  notice.value = 'Selección eliminada. Puedes deshacer la acción.'
}

function updateElement(patch: { name?: string; weak?: boolean }) {
  const id = item.value?.id
  store.edit((draft) => {
    const model = draft.models.er
    const found = [...model.entities, ...model.relationships].find((item) => item.id === id)
    if (found) {
      if (patch.name) found.name = patch.name
      if (patch.weak !== undefined && 'weak' in found) {
        found.weak = patch.weak
        if (!found.weak && found.identifyingRelationshipId) {
          const relationship = model.relationships.find(({ id }) => id === found.identifyingRelationshipId)
          if (relationship) relationship.identifying = false
          delete found.identifyingRelationshipId
        }
      }
    }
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

const cardinalities = [[0, 1], [1, 1], [0, 'N'], [1, 'N']] as const
function cardinality(index: number, event: Event) {
  const value = cardinalities.find(([min, max]) => `${min},${max}` === (event.target as HTMLSelectElement).value)
  if (value) editRelation((found) => { [found.ends[index].min, found.ends[index].max] = value })
}

function findGroup(group: Attribute[], id: string): Attribute[] | undefined {
  if (group.some((attribute) => attribute.id === id)) return group
  for (const attr of group) {
    const found = findGroup(attr.children ?? [], id)
    if (found) return found
  }
}

function editAttributes(update: (group: Attribute[]) => void) {
  const id = item.value?.id
  store.edit((draft) => {
    const { entities, relationships } = draft.models.er
    const owner = [...entities, ...relationships].find((item) => item.id === id)
    if (owner) update(owner.attributes)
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
  editAttributes((group) => {
    const found = findGroup(group, id)
    if (found) found.splice(found.findIndex((item) => item.id === id), 1)
  })
}
function inspectAttribute(id: string, attribute: string) { choose(id); attributeSelection.value = attribute }

function history(redo = false) {
  if (redo) store.redo()
  else store.undo()
  if (!active.value || !diagram.value) return
  const visible = new Set(getNodes(active.value, diagram.value).map(({ id }) => id))
  selection.value = selection.value.filter((id) => visible.has(id))
  notice.value = redo ? 'Acción rehecha.' : 'Acción deshecha.'
}

function exportJson() {
  if (!active.value) return
  const content = JSON.stringify(active.value, null, 2)
  download(new Blob([content], { type: 'application/vnd.dbmodeler+json' }), filename(active.value.project.name) + '.dbm.json')
}

function shortcuts(event: KeyboardEvent) {
  if (!active.value || event.defaultPrevented) return
  const mod = event.ctrlKey || event.metaKey
  const key = event.key.toLowerCase()
  if (mod && key === 's') { event.preventDefault(); void store.flush(); exportJson(); return }
  if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return
  if (mod && (key === 'z' || key === 'y')) {
    event.preventDefault()
    if (key === 'y' || event.shiftKey ? store.canRedo : store.canUndo) history(key === 'y' || event.shiftKey)
    return
  }
  if (!diagram.value || mod && key !== 'a') return
  const nodes = getNodes(active.value, diagram.value)
  if (mod && key === 'a') { event.preventDefault(); selection.value = nodes.map(({ id }) => id); return }
  if (key === 'escape') {
    if (canvas.value?.cancel()) return
    if (tool.value === 'relation') chooseTool('select')
    else choose()
  }
  if (key === 'f2' && selection.value.length === 1) { event.preventDefault(); void rename(selection.value[0]) }
  if (key === 'delete' || key === 'backspace') { event.preventDefault(); remove() }
  if (key === '+' || key === '=') canvas.value?.zoom(1.2)
  if (key === '-') canvas.value?.zoom(1 / 1.2)
  if (key === '0') canvas.value?.reset()
  const arrows: Record<string, Point> = { arrowleft: { x: -1, y: 0 }, arrowright: { x: 1, y: 0 },
    arrowup: { x: 0, y: -1 }, arrowdown: { x: 0, y: 1 } }
  if (arrows[key] && selection.value.length) {
    event.preventDefault()
    const { x, y } = arrows[key]
    const step = event.shiftKey ? 10 : 1
    move(Object.fromEntries(nodes.filter(({ id }) => selection.value.includes(id)).map((node) =>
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
        <ThemePicker />
      </div>
    </header>
    <main v-if="active && diagram && er" class="editor-main">
      <div class="editor-bar">
        <div class="model-label"><Square :size="16" /> {{ es.er }} <span>Chen clásico</span></div>
        <label v-if="active.diagrams.length > 1" class="diagram-picker">Diagrama
          <select :value="diagram.id" @change="diagramId = ($event.target as HTMLSelectElement).value">
            <option v-for="view in active.diagrams" :key="view.id" :value="view.id">{{ view.name }}</option>
          </select>
        </label>
        <div class="actions">
          <button type="button" class="icon-button" :disabled="!store.canUndo" :title="es.undo" :aria-label="es.undo" @click="history()"><Undo2 :size="18" /></button>
          <button type="button" class="icon-button" :disabled="!store.canRedo" :title="es.redo" :aria-label="es.redo" @click="history(true)"><Redo2 :size="18" /></button>
          <button type="button" class="icon-button delete-tool" :disabled="!selection.length" title="Eliminar selección" aria-label="Eliminar selección" @click="remove"><Trash2 :size="17" /></button>
        </div>
      </div>
      <div class="editor-layout" :class="{ 'properties-collapsed': collapsed }">
        <nav class="tool-rail" aria-label="Herramientas del diagrama">
          <button type="button" class="tool" :class="{ active: tool === 'select' }" :aria-pressed="tool === 'select'" title="Seleccionar" @click="chooseTool('select')">
            <MousePointer2 :size="19" /><span>Seleccionar</span>
          </button>
          <button type="button" class="tool" title="Añadir entidad" aria-label="Añadir entidad" @click="newEntity"><Square :size="19" /><span>Entidad</span></button>
          <button type="button" class="tool" :class="{ active: tool === 'relation' }" :disabled="!er.entities.length" :aria-pressed="tool === 'relation'" title="Crear relación" aria-label="Crear relación" @click="chooseTool('relation')">
            <Diamond :size="19" /><span>Relación</span>
          </button>
        </nav>
        <ChenCanvas ref="canvas" :project="active" :diagram="diagram" :selection="selection" :tool="tool" :source="source"
          @select="choose" @area="selection = $event" @activate="rename" @connect="connect" @move="move" @viewport="updateViewport" @inspect-attribute="inspectAttribute">
          <span class="empty-icon"><Square :size="25" /></span>
          <h2>{{ es.empty }}</h2>
          <p>Identifica qué objetos quieres representar y qué datos describen a cada uno.</p>
          <button type="button" class="button primary" @click="newEntity"><Plus :size="16" /> Crear entidad</button>
        </ChenCanvas>
        <aside class="properties" aria-label="Propiedades del elemento">
          <button type="button" class="properties-heading" :aria-expanded="!collapsed" @click="collapsed = !collapsed">{{ es.properties }}
            <ChevronDown v-if="collapsed" :size="17" /><ChevronUp v-else :size="17" />
          </button>
          <div v-show="!collapsed" class="properties-body">
            <template v-if="item">
              <p class="selection-kind"><Diamond v-if="relation" :size="14" /><Square v-else :size="14" /> {{ relation ? es.relation : es.entity }}</p>
              <label class="field">{{ es.name }}<input :key="item.id" ref="nameField" :value="item.name" maxlength="120"
                @change="(event) => {
                  const input = event.target as HTMLInputElement
                  if (input.value.trim()) updateElement({ name: input.value.trim() })
                  else input.value = item?.name ?? ''
                }" @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
                @keydown.esc.stop="(event) => { (event.target as HTMLInputElement).value = item?.name ?? ''; (event.target as HTMLInputElement).blur() }" /></label>
              <label v-if="entity" class="check"><input type="checkbox" :checked="entity.weak"
                @change="updateElement({ weak: ($event.target as HTMLInputElement).checked })" /> Entidad débil</label>
              <template v-if="relation">
                <label class="check"><input type="checkbox" :checked="relation.identifying" @change="setIdentifying" /> Relación de identificación</label>
                <fieldset v-for="(end, index) in relation.ends" :key="index" class="end-fields">
                  <legend>{{ index ? 'Destino' : 'Origen' }} · {{ nameOf(end.entityId) }}</legend>
                  <div class="field-pair">
                    <label class="field">Cardinalidad<select :value="`${end.min},${end.max}`" @change="cardinality(index, $event)">
                      <option v-if="typeof end.max === 'number' && end.max !== 1" :value="`${end.min},${end.max}`">({{ end.min }}, {{ end.max }})</option>
                      <option v-for="[min, max] in cardinalities" :key="`${min},${max}`" :value="`${min},${max}`">({{ min }}, {{ max }})</option>
                    </select></label>
                    <label class="field">Rol<input :value="end.role ?? ''" maxlength="120" @change="(event) => editRelation((item) => { item.ends[index].role = (event.target as HTMLInputElement).value.trim() || undefined })" /></label>
                  </div>
                </fieldset>
              </template>
              <div class="attribute-heading"><h2>Atributos</h2><button type="button" class="icon-button" title="Añadir atributo" aria-label="Añadir atributo" @click="addAttribute()"><Plus :size="17" /></button></div>
              <p v-if="!item.attributes.length" class="muted">Añade los datos que describe este elemento.</p>
              <AttributeFields v-for="attribute in item.attributes" :key="attribute.id" :attribute="attribute" :selected="attributeSelection"
                @change="changeAttribute" @add="addAttribute" @remove="removeAttribute" />
            </template>
            <p v-else-if="selection.length" class="muted">{{ selection.length }} elementos seleccionados. Puedes moverlos juntos o eliminar la selección.</p>
            <p v-else class="muted">Selecciona una entidad o una relación para editar su nombre, atributos y cardinalidades.</p>
          </div>
        </aside>
      </div>
      <footer class="editor-footer">
        <span role="status">{{ tool === 'relation' ? connectionHint : notice || 'Rueda para acercar · Espacio + arrastre para desplazar' }}</span>
        <span>{{ er.entities.length }} entidades · {{ er.relationships.length }} relaciones</span>
      </footer>
    </main>
    <main v-else class="project-main">
      <p v-if="loading" role="status">Abriendo proyecto…</p>
      <p v-else class="alert" role="alert">{{ error }}</p>
    </main>
  </div>
</template>
