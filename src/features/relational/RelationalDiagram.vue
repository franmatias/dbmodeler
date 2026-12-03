<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, useId, watch } from 'vue'
import { Expand, ImageDown, Maximize, Minimize, Minus, Plus, Route, SlidersHorizontal } from 'lucide-vue-next'
import DiagramMinimap from '../../components/DiagramMinimap.vue'
import LayoutPicker from '../../components/LayoutPicker.vue'
import { diagramBounds, type Box, type LayoutAlgorithm, type Point } from '../../domain/layout'
import { filename, type RelationalDiagramLayout } from '../../domain/model/project'
import { columnTypeLabel, type RelationalModel } from '../../domain/model/relational'
import type { RelationalLayout } from './layout'
import { routeTableLink, tableGeometry } from './geometry'
import sceneStyles from './scene.css?raw'

const props = defineProps<{ model: RelationalModel; layout?: RelationalDiagramLayout; selected?: string; title: string }>()
const emit = defineEmits<{ select: [id: string]; layout: [layout: RelationalDiagramLayout] }>()
const panel = ref<HTMLElement>()
const svg = ref<SVGSVGElement>()
const scene = ref<SVGGElement>()
const exportDialog = ref<HTMLDialogElement>()
const displayDialog = ref<HTMLDialogElement>()
const data = shallowRef<RelationalLayout>()
const error = ref('')
const loading = ref(false)
const expanded = ref(false)
const highlight = ref(false)
const preview = shallowRef<{ id: string; x: number; y: number }>()
const marker = useId()
const exportTitle = useId()
const displayTitle = useId()
const algorithm = computed(() => props.layout?.algorithm ?? 'layered')
const display = computed(() => props.layout?.display ?? { types: true, keys: true, compact: false })
const compact = computed(() => data.value?.compact ?? display.value.compact)
const geometry = computed(() => tableGeometry(compact.value))
const layoutRevision = ref(0)
const camera = shallowRef<Box>({ x: 0, y: 0, width: 1, height: 1 })
const viewBox = computed(() => Object.values(camera.value).join(' '))
const topology = computed(() => JSON.stringify(props.model.tables.map((table) =>
  [table.id, table.columns.map(({ id }) => id), table.foreignKeys.map(({ id, columns, refTable, refColumns }) => [id, columns, refTable, refColumns])])))
const columnInfo = computed(() => new Map(props.model.tables.flatMap((table) =>
  table.columns.map((column, index) => [column.id, { index, label: table.name + '.' + column.name }]))))
const tables = computed(() => {
  const current = new Map(props.model.tables.map((table) => [table.id, table]))
  const manual = new Map(props.layout?.positions.map((point) => [point.id, point]))
  return data.value?.tables.flatMap((position) => {
    const table = current.get(position.id)
    if (!table) return []
    const location = preview.value?.id === table.id ? preview.value : manual.get(table.id) ?? position
    const foreign = new Set(table.foreignKeys.flatMap(({ columns }) => columns))
    const unique = new Set([...table.uniques, ...table.indexes.filter(({ unique }) => unique)]
      .filter(({ columns }) => columns.length === 1).map(({ columns }) => columns[0]))
    return [{ ...position, x: location.x, y: location.y, name: table.name, columns: table.columns.map((column) => ({
      ...column, typeLabel: columnTypeLabel(column.type), pk: table.primaryKey.includes(column.id), fk: foreign.has(column.id), unique: unique.has(column.id),
    })) }]
  }) ?? []
})
const links = computed(() => {
  const byId = new Map(tables.value.map((table) => [table.id, table]))
  const manual = new Set(props.layout?.positions.map(({ id }) => id))
  return data.value?.links.flatMap((link, index) => {
    const source = byId.get(link.sourceTable)
    const target = byId.get(link.targetTable)
    const from = columnInfo.value.get(link.from)
    const to = columnInfo.value.get(link.to)
    if (!source || !target || !from || !to) return []
    const reroute = manual.has(source.id) || manual.has(target.id) || preview.value?.id === source.id || preview.value?.id === target.id
    return [{ ...link, label: from.label + ' → ' + to.label,
      path: reroute ? routeTableLink(source, target, from.index, to.index, source.id === target.id, index, compact.value) : link.path,
      active: highlight.value && (!props.selected || [source.id, target.id].includes(props.selected)),
    }]
  }) ?? []
})

watch([topology, algorithm, layoutRevision, () => display.value.compact], (_, __, cleanup) => {
  error.value = ''
  if (!props.model.tables.length) { data.value = undefined; loading.value = false; return }
  loading.value = true
  let worker: Worker | undefined
  function finish(layout?: RelationalLayout) {
    worker?.terminate()
    loading.value = false
    if (!layout) { error.value = 'No se pudo organizar el diagrama.'; return }
    data.value = layout
    void nextTick(fit)
  }
  try {
    worker = new Worker(new URL('../er/layout.worker.ts', import.meta.url), { type: 'module' })
    cleanup(() => worker?.terminate())
    worker.onmessage = (event: MessageEvent<RelationalLayout | null>) => finish(event.data ?? undefined)
    worker.onerror = () => finish()
    worker.postMessage({ model: toRaw(props.model), algorithm: algorithm.value, compact: display.value.compact })
  } catch { finish() }
}, { immediate: true })

function organize(value: LayoutAlgorithm) {
  emit('layout', { algorithm: value, positions: [], display: props.layout?.display })
  layoutRevision.value++
}
function fit() {
  const bounds = scene.value?.getBBox()
  if (bounds) camera.value = diagramBounds([bounds], 24)
}
function world(clientX: number, clientY: number) {
  const transform = svg.value?.getScreenCTM()
  return transform ? new DOMPoint(clientX, clientY).matrixTransform(transform.inverse()) : undefined
}
function zoom(factor: number, anchor?: DOMPoint) {
  const current = camera.value
  const width = current.width * factor
  if (!data.value || width < 100 || width > Math.max(1000, (scene.value?.getBBox().width ?? data.value.width) * 5)) return
  const at = anchor ?? { x: current.x + current.width / 2, y: current.y + current.height / 2 }
  camera.value = { x: at.x - (at.x - current.x) * factor, y: at.y - (at.y - current.y) * factor, width, height: current.height * factor }
}
function recenter(point: Point) {
  camera.value = { ...camera.value, x: point.x - camera.value.width / 2, y: point.y - camera.value.height / 2 }
}

let drag: { pointer: number; sx: number; sy: number; inverse: DOMMatrix; camera: Box; table?: { id: string; x: number; y: number }; moved: boolean } | undefined
function startMove(event: PointerEvent, table?: { id: string; x: number; y: number }) {
  if (event.button !== 0 || drag) return
  const inverse = svg.value?.getScreenCTM()?.inverse()
  if (!inverse) return
  svg.value?.setPointerCapture(event.pointerId)
  drag = { pointer: event.pointerId, sx: event.clientX, sy: event.clientY, inverse, camera: camera.value, table, moved: false }
}
function bounded(value: number) { return Math.min(1e6, Math.max(-1e6, Math.round(value * 10) / 10)) }
function move(event: PointerEvent) {
  if (!drag || drag.pointer !== event.pointerId) return
  const { sx, sy, inverse, table } = drag
  if (!drag.moved && Math.hypot(event.clientX - sx, event.clientY - sy) < 4) return
  drag.moved = true
  const from = new DOMPoint(sx, sy).matrixTransform(inverse)
  const to = new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse)
  if (table) preview.value = { id: table.id, x: bounded(table.x + to.x - from.x), y: bounded(table.y + to.y - from.y) }
  else camera.value = { ...drag.camera, x: drag.camera.x + from.x - to.x, y: drag.camera.y + from.y - to.y }
}
function remember() {
  emit('layout', { algorithm: algorithm.value, display: props.layout?.display,
    positions: tables.value.map(({ id, x, y }) => ({ id, x: bounded(x), y: bounded(y) })) })
}
function setDisplay(key: 'types' | 'keys' | 'compact', event: Event) {
  const checked = (event.target as HTMLInputElement).checked
  emit('layout', { algorithm: algorithm.value, positions: props.layout?.positions ?? [], display: { ...display.value, [key]: checked } })
}
function stopMove(event: PointerEvent) {
  if (!drag || drag.pointer !== event.pointerId) return
  if (event.type === 'pointerup') {
    if (preview.value && drag.moved) remember()
    else if (!drag.moved) emit('select', drag.table?.id ?? '')
  }
  preview.value = undefined
  drag = undefined
}
function tableKey(event: KeyboardEvent, table: { id: string; x: number; y: number }) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    emit('select', table.id)
    return
  }
  const axes: Record<string, Point> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
    ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } }
  const direction = axes[event.key]
  if (!direction) return
  event.preventDefault()
  const step = event.shiftKey ? 30 : 10
  preview.value = { id: table.id, x: bounded(table.x + direction.x * step), y: bounded(table.y + direction.y * step) }
  remember()
  preview.value = undefined
}

async function fullscreen() {
  if (expanded.value) {
    expanded.value = false
    if (document.fullscreenElement === panel.value) await document.exitFullscreen().catch(() => {})
    return
  }
  expanded.value = true
  try { await panel.value?.requestFullscreen?.() } catch { /* The same panel can fill the viewport with CSS. */ }
}
function syncFullscreen() { expanded.value = document.fullscreenElement === panel.value }
function escape(event: KeyboardEvent) {
  if (event.target instanceof Element && event.target.closest('dialog')) return
  if (expanded.value) void fullscreen()
  else emit('select', '')
}
onMounted(() => document.addEventListener('fullscreenchange', syncFullscreen))
onBeforeUnmount(() => {
  document.removeEventListener('fullscreenchange', syncFullscreen)
  if (document.fullscreenElement === panel.value) void document.exitFullscreen().catch(() => {})
})

async function saveImage(format: 'png' | 'svg') {
  if (!scene.value) return
  exportDialog.value?.close()
  error.value = ''
  try {
    const { exportImage } = await import('../er/exportImage')
    await exportImage(scene.value, filename(props.title) + '-relacional', format, sceneStyles)
  } catch { error.value = 'No se pudo exportar la imagen del diagrama.' }
}
function short(text: string, limit: number) { return text.length > limit ? text.slice(0, limit - 1) + '…' : text }
</script>

<template>
  <section ref="panel" class="rel-diagram" :class="{ 'is-expanded': expanded }" aria-label="Diagrama relacional"
    @keydown.esc="escape">
    <header class="rel-section-title">
      <h3>Diagrama relacional</h3>
      <div class="actions">
        <LayoutPicker :disabled="loading" @arrange="organize" />
        <button type="button" class="button small" aria-haspopup="dialog" @click="displayDialog?.showModal()">
          <SlidersHorizontal :size="16" /> Vista
        </button>
        <button type="button" class="button small" :aria-pressed="highlight" :disabled="!links.length"
          @click="highlight = !highlight"><Route :size="16" /> Resaltar referencias</button>
        <button type="button" class="button small" :disabled="!data" aria-label="Exportar imagen relacional"
          aria-haspopup="dialog" @click="exportDialog?.showModal()"><ImageDown :size="16" /> Exportar imagen</button>
        <button type="button" class="icon-button" :aria-label="expanded ? 'Salir de pantalla completa' : 'Pantalla completa'"
          :title="expanded ? 'Salir de pantalla completa' : 'Pantalla completa'" :aria-pressed="expanded" @click="fullscreen">
          <Minimize v-if="expanded" :size="17" /><Maximize v-else :size="17" />
        </button>
        <button type="button" class="icon-button" aria-label="Alejar diagrama" :disabled="!data" @click="zoom(1.25)"><Minus :size="17" /></button>
        <button type="button" class="icon-button" aria-label="Acercar diagrama" :disabled="!data" @click="zoom(.8)"><Plus :size="17" /></button>
        <button type="button" class="button small" :disabled="!data" @click="fit"><Expand :size="15" /> Ajustar diagrama</button>
      </div>
    </header>
    <p v-if="error" class="alert" role="alert">{{ error }}</p>
    <p v-else-if="loading && !data" class="muted" role="status">Organizando las tablas…</p>
    <div v-if="data" class="rel-diagram-frame">
      <svg ref="svg" :viewBox="viewBox" role="group" aria-label="Lienzo relacional" class="rel-diagram-canvas"
        @pointerdown="startMove($event)" @pointermove="move" @pointerup="stopMove" @pointercancel="stopMove" @lostpointercapture="stopMove"
        @wheel.prevent="zoom($event.deltaY < 0 ? .9 : 1.1, world($event.clientX, $event.clientY))">
        <g ref="scene" :class="{ 'rel-compact': compact }">
          <defs>
            <marker :id="marker" markerWidth="6" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="userSpaceOnUse">
              <path d="M 0 0 L 6 3.5 L 0 7 Z" fill="var(--accent)" />
            </marker>
          </defs>
          <path v-for="link in links" :key="link.id" class="rel-fk-link" :class="{ 'is-related': link.active }"
            :d="link.path" :marker-end="'url(#' + marker + ')'" :data-from="link.from" :data-to="link.to">
            <title>{{ link.label }}</title>
          </path>
          <g data-export-ignore="" class="rel-motion" aria-hidden="true">
            <template v-for="link in links" :key="link.id">
              <circle v-if="link.active" r="3.5" class="rel-flow-dot">
                <animateMotion :path="link.path" dur="2.2s" repeatCount="indefinite" />
              </circle>
            </template>
          </g>
          <g v-for="table in tables" :key="table.id" class="rel-diagram-table" :transform="'translate(' + table.x + ' ' + table.y + ')'"
            :aria-label="'Seleccionar tabla ' + table.name + ' en el diagrama'" :aria-pressed="selected === table.id" role="button" tabindex="0"
            @pointerdown.stop="startMove($event, table)" @keydown="tableKey($event, table)"
            @click="!$event.detail && emit('select', table.id)">
            <rect class="rel-diagram-card" :width="table.width" :height="table.height" rx="7" />
            <path class="rel-diagram-header" :d="'M 7 0 H ' + (table.width - 7) + ' Q ' + table.width + ' 0 ' + table.width + ' 7 V ' + geometry.header + ' H 0 V 7 Q 0 0 7 0 Z'" />
            <text class="rel-diagram-name" x="12" :y="geometry.header / 2">{{ short(table.name, compact ? 24 : 28) }}</text>
            <g v-for="(column, index) in table.columns" :key="column.id" class="rel-diagram-column"
              :transform="'translate(0 ' + (geometry.header + index * geometry.row) + ')'">
              <title>{{ column.name }}{{ display.types ? ' · ' + column.typeLabel : '' }}</title>
              <line :x2="table.width" />
              <text v-if="display.keys" class="rel-column-key" x="8" :y="geometry.row / 2">{{ [column.pk ? 'PK' : '', column.fk ? 'FK' : '', column.unique && !column.pk ? 'U' : ''].filter(Boolean).join('·') }}</text>
              <text :x="display.keys ? 54 : 10" :y="geometry.row / 2">{{ short(column.name, (compact ? 14 : 20) + (display.keys ? 0 : 6) + (display.types ? 0 : 7)) }}</text>
              <text v-if="display.types" class="rel-column-type" :x="table.width - 8" :y="geometry.row / 2">{{ column.typeLabel }}</text>
            </g>
          </g>
        </g>
      </svg>
      <DiagramMinimap :items="tables" :viewport="camera" @center="recenter" />
    </div>
    <p v-if="display.keys" class="muted rel-diagram-key">PK · Clave primaria &nbsp; FK · Clave foránea &nbsp; U · Única</p>
    <dialog ref="displayDialog" class="dialog" :aria-labelledby="displayTitle">
      <h2 :id="displayTitle">Vista del diagrama</h2>
      <label class="check"><input type="checkbox" :checked="display.types" @change="setDisplay('types', $event)" /> Mostrar tipos</label>
      <label class="check"><input type="checkbox" :checked="display.keys" @change="setDisplay('keys', $event)" /> Mostrar claves</label>
      <label class="check"><input type="checkbox" :checked="display.compact" @change="setDisplay('compact', $event)" /> Vista compacta</label>
      <div class="dialog-actions"><button type="button" class="button" @click="displayDialog?.close()">Cerrar</button></div>
    </dialog>
    <dialog ref="exportDialog" class="dialog" :aria-labelledby="exportTitle">
      <h2 :id="exportTitle">Exportar imagen relacional</h2>
      <div class="dialog-actions">
        <button type="button" class="button" @click="exportDialog?.close()">Cancelar</button>
        <button type="button" class="button" @click="saveImage('svg')">Descargar SVG</button>
        <button type="button" class="button primary" @click="saveImage('png')">Descargar PNG</button>
      </div>
    </dialog>
  </section>
</template>
