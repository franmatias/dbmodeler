
<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { Expand, Hand, Minus, Plus } from 'lucide-vue-next'
import DiagramMinimap from '../../components/DiagramMinimap.vue'
import type { Diagram, ProjectFile } from '../../domain/model/project'
import AttributeSymbol from './AttributeSymbol.vue'
import CrowFoot from './CrowFoot.vue'
import { getAttributeNodes, getEdges, getNodes, getSpecializations, markerTransform, shortName, type Point } from './diagram'

const props = defineProps<{
  project: ProjectFile; diagram: Diagram; selection: string[]; tool: 'select' | 'relation' | 'pan'; source?: string; selectedAttribute?: string
}>()
const emit = defineEmits<{
  select: [id?: string, toggle?: boolean]; area: [ids: string[]]; activate: [id: string]
  connect: [id: string]; move: [positions: Record<string, Point>]; viewport: [value: Diagram['viewport']]
  inspectAttribute: [owner: string, attribute: string]
  moveAttribute: [id: string, offset: Point]
  togglePan: []
}>()
const svg = ref<SVGSVGElement>()
const scene = ref<SVGGElement>()
const size = shallowRef({ width: 0, height: 0 })
const viewport = shallowRef<Diagram['viewport']>(props.diagram.viewport)
const positions = shallowRef<Record<string, Point>>({})
const box = shallowRef<{ start: Point; end: Point }>()
const space = ref(false)
const panning = ref(false)
const appearance = computed(() => props.diagram.appearance)
const gridStep = computed(() => Math.max(12, 24 * viewport.value.zoom))
const canvasStyle = computed(() => ({
  '--diagram-bg': appearance.value?.background,
  '--diagram-stroke': appearance.value?.stroke,
  '--diagram-weight': appearance.value?.weight === 'bold' ? '2.7px' : appearance.value?.weight === 'fine' ? '1px' : undefined,
  '--diagram-corner': appearance.value?.shape === 'rounded' ? '12px' : undefined,
  '--diagram-dash': appearance.value?.connections === 'dashed' ? '7 5' : undefined,
}))

type Gesture = {
  pointer: number; start: Point; moved: boolean; pan?: Diagram['viewport'];
  origins?: Record<string, Point>; area?: boolean; id?: string; attribute?: string
}
let gesture: Gesture | undefined
let lastClick: { id: string; time: number } | undefined

watch(() => props.diagram.viewport, (value) => { if (!gesture) viewport.value = value })
watch(() => props.diagram.id, () => cancel())
const nodes = computed(() => getNodes(props.project, props.diagram).map((node) => ({ ...node, ...positions.value[node.id] })))
const attributes = computed(() => getAttributeNodes(nodes.value, props.diagram, positions.value).map((attr) => {
  const compact = appearance.value?.attributeSymbol === 'circle'
  return { ...attr, start: { x: attr.from.x - (compact && attr.parentAttribute ? 51 : 0), y: attr.from.y },
    end: { x: attr.x - (compact ? 51 : 0), y: attr.y } }
}))
const notes = computed(() => (props.diagram.notes ?? []).map((note) => ({
  ...note, ...positions.value[note.id], lines: note.text.match(/.{1,28}(?:\s|$)|.{1,28}/gu)?.map((line) => line.trim()) ?? [],
})))
const selectables = computed(() => [...nodes.value, ...notes.value])
const edges = computed(() => getEdges(props.project, nodes.value).map((edge) => ({
  ...edge,
  marker: edge.exact || (edge.end.min === null && edge.end.max === null) ? undefined
    : markerTransform(edge, routes.value.get('r:' + edge.key)?.points),
})))
const specializations = computed(() => getSpecializations(props.project, nodes.value, props.diagram))
const mapItems = computed(() => [
  ...nodes.value.map(({ id, x, y, relationship }) => ({ id, x: x - (relationship ? 85 : 76), y: y - (relationship ? 42 : 25), width: relationship ? 170 : 152, height: relationship ? 84 : 50 })),
  ...attributes.value.map(({ item, x, y }) => ({ id: item.id, x: x - 63, y: y - 20, width: 126, height: 40 })),
  ...notes.value.map(({ id, x, y, lines }) => ({ id, x: x - 110, y: y - lines.length * 9 - 8, width: 220, height: lines.length * 18 + 16 })),
])
const mapViewport = computed(() => ({
  x: -viewport.value.x / viewport.value.zoom, y: -viewport.value.y / viewport.value.zoom,
  width: size.value.width / viewport.value.zoom, height: size.value.height / viewport.value.zoom,
}))
watch(svg, (element, _, cleanup) => {
  if (!element) return
  const measure = () => { size.value = { width: element.clientWidth, height: element.clientHeight } }
  const observer = new ResizeObserver(measure)
  measure()
  observer.observe(element)
  cleanup(() => observer.disconnect())
})
const routes = computed(() => new Map(Object.keys(positions.value).length ? [] : props.diagram.layout?.routes.map((route) => [route.key, route])))

function routePath(key: string, from: Point, to: Point) {
  const points = routes.value.get(key)?.points
  if (!points?.length) return undefined
  const first = points[0]
  const last = points[points.length - 1]
  const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
  const forward = distance(first, from) + distance(last, to) <= distance(first, to) + distance(last, from)
  return 'M ' + [forward ? from : to, ...points, forward ? to : from].map(({ x, y }) => `${x} ${y}`).join(' L ')
}

function local(event: MouseEvent): Point {
  const rect = svg.value!.getBoundingClientRect()
  return { x: event.clientX - rect.left, y: event.clientY - rect.top }
}

function world(point: Point) {
  return { x: (point.x - viewport.value.x) / viewport.value.zoom, y: (point.y - viewport.value.y) / viewport.value.zoom }
}

function start(event: PointerEvent, id?: string, kind: 'entity' | 'other' | 'attribute' = 'other') {
  if (gesture || ![0, 1].includes(event.button)) return
  const pan = props.tool === 'pan' || event.button === 1 || space.value || (!id && event.pointerType === 'touch')
  if (!pan && id && props.tool === 'relation') {
    if (kind === 'entity') emit('connect', id)
    return
  }
  if (event.button === 1) event.preventDefault()
  const attr = !pan && kind === 'attribute' ? attributes.value.find(({ item }) => item.id === id) : undefined
  const toggle = event.shiftKey || event.ctrlKey || event.metaKey
  if (attr) emit('inspectAttribute', attr.ownerId, attr.item.id)
  else if (!pan && id && (toggle || !props.selection.includes(id) || props.selectedAttribute)) emit('select', id, toggle)
  if (!attr && !pan && id && toggle && props.selection.includes(id)) return
  const moving = props.selection.includes(id ?? '') ? props.selection : id
    ? toggle ? [...props.selection, id] : [id] : []
  const origins = attr ? { [attr.item.id]: { x: attr.x, y: attr.y } }
    : id && !pan ? Object.fromEntries(selectables.value.filter((node) => moving.includes(node.id))
    .map(({ id, x, y }) => [id, { x, y }])) : undefined
  gesture = { pointer: event.pointerId, start: local(event), moved: false, id: pan || toggle || attr ? undefined : id, attribute: attr?.item.id,
    pan: pan ? viewport.value : undefined, origins, area: !id && !pan }
  panning.value = pan
  svg.value?.setPointerCapture(event.pointerId)
  if (!id) svg.value?.focus({ preventScroll: true })
}

function update(event: PointerEvent) {
  if (!gesture || gesture.pointer !== event.pointerId) return
  const end = local(event)
  const dx = end.x - gesture.start.x
  const dy = end.y - gesture.start.y
  if (!gesture.moved && Math.hypot(dx, dy) < 4) return
  gesture.moved = true
  if (gesture.pan) {
    viewport.value = { ...gesture.pan, x: gesture.pan.x + dx, y: gesture.pan.y + dy }
  } else if (gesture.origins) {
    positions.value = Object.fromEntries(Object.entries(gesture.origins).map(([id, point]) => [
      id, { x: Math.round(point.x + dx / viewport.value.zoom), y: Math.round(point.y + dy / viewport.value.zoom) },
    ]))
  } else if (gesture.area) box.value = { start: world(gesture.start), end: world(end) }
}

function finish(event: PointerEvent) {
  if (!gesture || gesture.pointer !== event.pointerId) return
  const previous = gesture
  gesture = undefined
  panning.value = false
  if (previous.pan && previous.moved) emit('viewport', viewport.value)
  if (previous.origins && previous.moved) {
    if (previous.attribute) {
      const attr = attributes.value.find(({ item }) => item.id === previous.attribute)
      if (attr) emit('moveAttribute', attr.item.id, { x: attr.x - attr.from.x, y: attr.y - attr.from.y })
    } else emit('move', positions.value)
  }
  if (previous.id && !previous.moved) {
    if (lastClick?.id === previous.id && event.timeStamp - lastClick.time < 350) {
      emit('activate', previous.id)
      lastClick = undefined
    } else {
      emit('select', previous.id)
      lastClick = { id: previous.id, time: event.timeStamp }
    }
  } else lastClick = undefined
  if (box.value) {
    const { start, end } = box.value
    const ids = selectables.value.filter(({ x, y }) => x >= Math.min(start.x, end.x) && x <= Math.max(start.x, end.x)
      && y >= Math.min(start.y, end.y) && y <= Math.max(start.y, end.y)).map(({ id }) => id)
    emit('area', ids)
  } else if (previous.area && !previous.moved) emit('select')
  positions.value = {}
  box.value = undefined
}

function cancel() {
  const dragging = gesture
  gesture = undefined
  panning.value = false
  if (dragging && svg.value?.hasPointerCapture(dragging.pointer)) svg.value.releasePointerCapture(dragging.pointer)
  viewport.value = props.diagram.viewport
  positions.value = {}
  box.value = undefined
  return !!dragging
}

function zoom(multiplier: number, anchor?: Point) {
  if (!svg.value || gesture) return
  const center = anchor ?? { x: svg.value.clientWidth / 2, y: svg.value.clientHeight / 2 }
  const old = world(center)
  const value = Math.max(.001, Math.min(3, viewport.value.zoom * multiplier))
  viewport.value = { x: center.x - old.x * value, y: center.y - old.y * value, zoom: value }
  emit('viewport', viewport.value)
}

function fit() {
  if (!svg.value || !scene.value || gesture) return
  if (!selectables.value.length) viewport.value = { x: 0, y: 0, zoom: 1 }
  else {
    const bounds = scene.value.getBBox()
    const width = Math.max(1, svg.value.clientWidth)
    const height = Math.max(1, svg.value.clientHeight)
    const zoom = Math.max(.001, Math.min(1.3, width / (bounds.width + 90), height / (bounds.height + 90)))
    viewport.value = { zoom, x: width / 2 - (bounds.x + bounds.width / 2) * zoom,
      y: height / 2 - (bounds.y + bounds.height / 2) * zoom }
  }
  emit('viewport', viewport.value)
}

function action(event: KeyboardEvent, id: string, entity = false) {
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  event.stopPropagation()
  if (props.tool === 'relation') { if (entity) emit('connect', id) }
  else emit('select', id, event.shiftKey || event.ctrlKey || event.metaKey)
}

function center(): Point {
  return world({ x: (svg.value?.clientWidth ?? 600) / 2, y: (svg.value?.clientHeight ?? 400) / 2 })
}
function reset() { zoom(1 / viewport.value.zoom) }
function panBy(x: number, y: number) {
  if (gesture) return
  viewport.value = { ...viewport.value, x: viewport.value.x + x, y: viewport.value.y + y }
  emit('viewport', viewport.value)
}
function recenter(point: Point) {
  if (!gesture) panBy(size.value.width / 2 - point.x * viewport.value.zoom - viewport.value.x,
    size.value.height / 2 - point.y * viewport.value.zoom - viewport.value.y)
}

defineExpose({ center, zoom, fit, reset, cancel, panBy, scene })
</script>

<template>
  <div class="canvas" :style="canvasStyle"
    :class="{ 'can-pan': space || panning || tool === 'pan', 'can-connect': tool === 'relation', 'is-dragging': panning }">
    <svg
      ref="svg" class="diagram" tabindex="0" aria-label="Lienzo del diagrama Chen" role="group"
      @pointerdown="start($event)" @pointermove="update" @pointerup="finish" @pointercancel="cancel" @lostpointercapture="cancel"
      @wheel.prevent="zoom($event.deltaY < 0 ? 1.12 : 1 / 1.12, local($event))"
      @keydown.space.self.prevent="space = true" @keyup.space.self.prevent="space = false" @focusout="space = false"
    >
      <defs>
        <pattern id="grid" :width="gridStep" :height="gridStep" patternUnits="userSpaceOnUse"
          :x="viewport.x % gridStep" :y="viewport.y % gridStep">
          <path v-if="appearance?.grid === 'lines'" :d="`M ${gridStep} 0 H 0 V ${gridStep}`" class="grid-line" />
          <circle v-else cx="2" cy="2" r="1" class="grid-dot" />
        </pattern>
      </defs>
      <rect v-if="appearance?.grid !== 'none'" width="100%" height="100%" fill="url(#grid)" />
      <g :transform="`translate(${viewport.x} ${viewport.y}) scale(${viewport.zoom})`">
        <g ref="scene">
        <g aria-hidden="true">
          <g v-for="edge in edges" :key="edge.key" class="chen-edge">
            <path v-if="routes.has('r:' + edge.key)" :d="routePath('r:' + edge.key, edge.from, edge.to)" />
            <line v-else :x1="edge.from.x" :y1="edge.from.y" :x2="edge.to.x" :y2="edge.to.y" />
            <text v-if="edge.text" :x="routes.get('r:' + edge.key)?.label?.x ?? edge.label.x"
              :y="routes.get('r:' + edge.key)?.label?.y ?? edge.label.y">{{ edge.text }}</text>
            <CrowFoot v-if="edge.marker" :transform="edge.marker" :min="edge.end.min" :max="edge.end.max" />
          </g>
          <g v-for="group in specializations" :key="group.id" class="chen-isa">
            <template v-if="routes.has('j:' + group.id)">
              <path :d="routePath('j:' + group.id, group.parent, group.junction)" :class="{ 'isa-total': group.total }" />
              <path v-if="group.total" :d="routePath('j:' + group.id, group.parent, group.junction)" class="isa-total-gap" />
            </template>
            <template v-else>
              <line :x1="group.parent.x" :y1="group.parent.y" :x2="group.junction.x" :y2="group.junction.y" :transform="group.total ? 'translate(-2 0)' : undefined" />
              <line v-if="group.total" :x1="group.parent.x" :y1="group.parent.y" :x2="group.junction.x" :y2="group.junction.y" transform="translate(2 0)" />
            </template>
            <template v-for="child in group.children" :key="child.id">
              <path v-if="routes.has('j:' + JSON.stringify([group.id, child.id]))" :d="routePath('j:' + JSON.stringify([group.id, child.id]), group.junction, child)" />
              <line v-else :x1="group.junction.x" :y1="group.junction.y" :x2="child.x" :y2="child.y" />
            </template>
            <circle :cx="group.junction.x" :cy="group.junction.y" r="13" />
            <text :x="group.junction.x" :y="group.junction.y">{{ group.kind === 'disjoint' ? 'd' : 'o' }}</text>
          </g>
          <template v-for="attr in attributes" :key="attr.item.id">
            <path v-if="routes.has('a:' + attr.item.id)" class="attribute-edge" :d="routePath('a:' + attr.item.id, attr.start, attr.end)" />
            <line v-else class="attribute-edge" :x1="attr.start.x" :y1="attr.start.y" :x2="attr.end.x" :y2="attr.end.y" />
          </template>
        </g>
        <g v-for="node in nodes" :key="node.id" class="chen-node"
          :class="{ 'is-selected': selection.includes(node.id), 'is-source': source === node.id, diamond: node.relationship }"
          :transform="`translate(${node.x} ${node.y})`" tabindex="0" role="button"
          :aria-label="`${node.relationship ? 'Relación' : 'Entidad'} ${node.name}`"
          :aria-pressed="selection.includes(node.id)"
          @pointerdown.stop="start($event, node.id, node.relationship ? 'other' : 'entity')"
          @keydown="action($event, node.id, !node.relationship)"
        >
          <title>{{ node.name }}</title>
          <template v-if="node.relationship">
            <polygon points="0,-42 85,0 0,42 -85,0" class="symbol" />
            <polygon v-if="node.double" points="0,-35 70,0 0,35 -70,0" class="inner-symbol" />
          </template>
          <template v-else>
            <rect x="-76" y="-25" width="152" height="50" class="symbol" rx="1" />
            <rect v-if="node.double" x="-70" y="-19" width="140" height="38" class="inner-symbol" />
          </template>
          <text y="1">{{ shortName(node.name) }}</text>
        </g>
        <g v-for="attr in attributes" :key="attr.item.id" class="chen-attribute" :transform="`translate(${attr.x} ${attr.y})`"
          tabindex="0" role="button" :aria-label="`Atributo ${attr.item.name}`" :aria-pressed="selectedAttribute === attr.item.id"
          @pointerdown.stop="start($event, attr.item.id, 'attribute')"
          @keydown.enter.prevent.stop="emit('inspectAttribute', attr.ownerId, attr.item.id)"
          @keydown.space.prevent.stop="emit('inspectAttribute', attr.ownerId, attr.item.id)"
        >
          <title>{{ attr.item.name }}</title>
          <AttributeSymbol :attribute="attr.item" :label="attr.label" :compact="appearance?.attributeSymbol === 'circle'" />
        </g>
        <g v-for="note in notes" :key="note.id" class="chen-note" :transform="`translate(${note.x} ${note.y})`"
          tabindex="0" role="button" :aria-label="`Etiqueta ${note.text}`" :aria-pressed="selection.includes(note.id)"
          @pointerdown.stop="start($event, note.id)" @keydown="action($event, note.id)">
          <title>{{ note.text }}</title>
          <rect x="-110" :y="-note.lines.length * 9 - 8" width="220" :height="note.lines.length * 18 + 16" rx="7" />
          <text v-for="(line, index) in note.lines" :key="index" :y="(index - (note.lines.length - 1) / 2) * 18">{{ line }}</text>
        </g>
        </g>
        <rect v-if="box" class="selection-box" :x="Math.min(box.start.x, box.end.x)" :y="Math.min(box.start.y, box.end.y)"
          :width="Math.abs(box.end.x - box.start.x)" :height="Math.abs(box.end.y - box.start.y)" />
      </g>
    </svg>
    <div v-if="!selectables.length" class="canvas-empty"><slot /></div>
    <DiagramMinimap :items="mapItems" :viewport="mapViewport" @center="recenter" />
    <div class="canvas-controls" aria-label="Controles de zoom">
      <button type="button" aria-label="Desplazar lienzo" title="Desplazar lienzo (H)" :aria-pressed="tool === 'pan'" @click="emit('togglePan')"><Hand :size="17" /></button>
      <button type="button" aria-label="Alejar" title="Alejar" @click="zoom(1 / 1.2)"><Minus :size="16" /></button>
      <button type="button" class="zoom-value" aria-label="Restablecer zoom" title="Restablecer zoom" @click="reset">{{ Number((viewport.zoom * 100).toFixed(1)) }} %</button>
      <button type="button" aria-label="Acercar" title="Acercar" @click="zoom(1.2)"><Plus :size="16" /></button>
      <button type="button" class="fit-control" aria-label="Ajustar a pantalla" title="Ajustar a pantalla" @click="fit"><Expand :size="16" /> Ajustar</button>
    </div>
  </div>
</template>
