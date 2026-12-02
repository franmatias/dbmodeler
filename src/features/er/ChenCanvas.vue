
<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { Expand, Minus, Plus } from 'lucide-vue-next'
import type { Diagram, ProjectFile } from '../../domain/model/project'
import { getAttributeNodes, getBounds, getEdges, getNodes, shortName, type Point } from './diagram'

const props = defineProps<{
  project: ProjectFile; diagram: Diagram; selection: string[]; tool: 'select' | 'relation'; source?: string
}>()
const emit = defineEmits<{
  select: [id?: string, toggle?: boolean]; area: [ids: string[]]; activate: [id: string]
  connect: [id: string]; move: [positions: Record<string, Point>]; viewport: [value: Diagram['viewport']]
  inspectAttribute: [owner: string, attribute: string]
}>()
const svg = ref<SVGSVGElement>()
const viewport = shallowRef<Diagram['viewport']>(props.diagram.viewport)
const positions = shallowRef<Record<string, Point>>({})
const box = shallowRef<{ start: Point; end: Point }>()
const space = ref(false)

type Gesture = {
  pointer: number; start: Point; moved: boolean; pan?: Diagram['viewport'];
  origins?: Record<string, Point>; area?: boolean; id?: string
}
let gesture: Gesture | undefined
let lastClick: { id: string; time: number } | undefined

watch(() => props.diagram.viewport, (value) => { if (!gesture) viewport.value = value })
watch(() => props.diagram.id, () => cancel())
const nodes = computed(() => getNodes(props.project, props.diagram).map((node) => ({ ...node, ...positions.value[node.id] })))
const attributes = computed(() => getAttributeNodes(nodes.value))
const edges = computed(() => getEdges(props.project, nodes.value))

function local(event: MouseEvent): Point {
  const rect = svg.value!.getBoundingClientRect()
  return { x: event.clientX - rect.left, y: event.clientY - rect.top }
}

function world(point: Point) {
  return { x: (point.x - viewport.value.x) / viewport.value.zoom, y: (point.y - viewport.value.y) / viewport.value.zoom }
}

function start(event: PointerEvent, id?: string) {
  if (gesture || ![0, 1].includes(event.button)) return
  const pan = event.button === 1 || space.value || (!id && event.pointerType === 'touch')
  if (!pan && id && props.tool === 'relation') { emit('connect', id); return }
  if (event.button === 1) event.preventDefault()
  const toggle = event.shiftKey || event.ctrlKey || event.metaKey
  if (!pan && id && (toggle || !props.selection.includes(id))) emit('select', id, toggle)
  if (!pan && id && toggle && props.selection.includes(id)) return
  const moving = props.selection.includes(id ?? '') ? props.selection : id
    ? toggle ? [...props.selection, id] : [id] : []
  const origins = id && !pan ? Object.fromEntries(nodes.value.filter((node) => moving.includes(node.id))
    .map(({ id, x, y }) => [id, { x, y }])) : undefined
  gesture = { pointer: event.pointerId, start: local(event), moved: false, id: pan || toggle ? undefined : id,
    pan: pan ? viewport.value : undefined, origins, area: !id && !pan }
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
  if (previous.pan && previous.moved) emit('viewport', viewport.value)
  if (previous.origins && previous.moved) emit('move', positions.value)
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
    const ids = nodes.value.filter(({ x, y }) => x >= Math.min(start.x, end.x) && x <= Math.max(start.x, end.x)
      && y >= Math.min(start.y, end.y) && y <= Math.max(start.y, end.y)).map(({ id }) => id)
    emit('area', ids)
  } else if (previous.area && !previous.moved) emit('select')
  positions.value = {}
  box.value = undefined
}

function cancel() {
  const dragging = gesture
  gesture = undefined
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
  const value = Math.max(.15, Math.min(3, viewport.value.zoom * multiplier))
  viewport.value = { x: center.x - old.x * value, y: center.y - old.y * value, zoom: value }
  emit('viewport', viewport.value)
}

function fit() {
  if (!svg.value || gesture) return
  const bounds = getBounds([...nodes.value, ...attributes.value])
  if (!bounds) viewport.value = { x: 0, y: 0, zoom: 1 }
  else {
    const width = svg.value.clientWidth
    const height = svg.value.clientHeight
    const zoom = Math.max(.15, Math.min(1.3, width / (bounds.right - bounds.left), height / (bounds.bottom - bounds.top)))
    viewport.value = { zoom, x: width / 2 - (bounds.left + bounds.right) * zoom / 2,
      y: height / 2 - (bounds.top + bounds.bottom) * zoom / 2 }
  }
  emit('viewport', viewport.value)
}

function action(event: KeyboardEvent, id: string) {
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  event.stopPropagation()
  if (props.tool === 'relation') emit('connect', id)
  else emit('select', id, event.shiftKey || event.ctrlKey || event.metaKey)
}

function center(): Point {
  return world({ x: (svg.value?.clientWidth ?? 600) / 2, y: (svg.value?.clientHeight ?? 400) / 2 })
}
function reset() { zoom(1 / viewport.value.zoom) }

defineExpose({ center, zoom, fit, reset, cancel })
</script>

<template>
  <div class="canvas" :class="{ 'can-pan': space, 'can-connect': tool === 'relation' }">
    <svg
      ref="svg" class="diagram" tabindex="0" aria-label="Lienzo del diagrama Chen" role="group"
      @pointerdown="start($event)" @pointermove="update" @pointerup="finish" @pointercancel="cancel" @lostpointercapture="cancel"
      @wheel.prevent="zoom($event.deltaY < 0 ? 1.12 : 1 / 1.12, local($event))"
      @keydown.space.self.prevent="space = true" @keyup.space.self.prevent="space = false" @focusout="space = false"
    >
      <defs>
        <pattern id="grid" :width="24 * viewport.zoom" :height="24 * viewport.zoom" patternUnits="userSpaceOnUse"
          :x="viewport.x % (24 * viewport.zoom)" :y="viewport.y % (24 * viewport.zoom)">
          <circle cx="2" cy="2" r="1" class="grid-dot" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#grid)" />
      <g :transform="`translate(${viewport.x} ${viewport.y}) scale(${viewport.zoom})`">
        <g aria-hidden="true">
          <g v-for="edge in edges" :key="edge.key" class="chen-edge">
            <line :x1="edge.from.x" :y1="edge.from.y" :x2="edge.to.x" :y2="edge.to.y" :transform="edge.total ? 'translate(0 -2)' : undefined" />
            <line v-if="edge.total" :x1="edge.from.x" :y1="edge.from.y" :x2="edge.to.x" :y2="edge.to.y" transform="translate(0 2)" />
            <text :x="edge.label.x" :y="edge.label.y">{{ edge.text }}</text>
          </g>
          <line v-for="attr in attributes" :key="attr.item.id" class="attribute-edge" :x1="attr.from.x" :y1="attr.from.y" :x2="attr.x" :y2="attr.y" />
        </g>
        <g v-for="node in nodes" :key="node.id" class="chen-node"
          :class="{ 'is-selected': selection.includes(node.id), 'is-source': source === node.id, diamond: node.relationship }"
          :transform="`translate(${node.x} ${node.y})`" tabindex="0" role="button"
          :aria-label="`${node.relationship ? 'Relación' : 'Entidad'} ${node.name}`"
          :aria-pressed="selection.includes(node.id)"
          @pointerdown.stop="start($event, node.id)" @keydown="action($event, node.id)"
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
          tabindex="0" role="button" :aria-label="`Atributo ${attr.item.name}`"
          @pointerdown.stop @click="emit('inspectAttribute', attr.ownerId, attr.item.id)"
          @keydown.enter.prevent.stop="emit('inspectAttribute', attr.ownerId, attr.item.id)"
          @keydown.space.prevent.stop="emit('inspectAttribute', attr.ownerId, attr.item.id)"
        >
          <title>{{ attr.item.name }}</title>
          <ellipse rx="63" ry="20" :class="{ derived: attr.item.kind === 'derived' }" />
          <ellipse v-if="attr.item.isMultivalued" rx="58" ry="15" class="inner-symbol" />
          <text :class="{ 'key-attribute': attr.item.isKey }">{{ attr.label }}{{ attr.item.isOptional ? '?' : '' }}{{ attr.item.isUnique ? ' · U' : '' }}</text>
        </g>
        <rect v-if="box" class="selection-box" :x="Math.min(box.start.x, box.end.x)" :y="Math.min(box.start.y, box.end.y)"
          :width="Math.abs(box.end.x - box.start.x)" :height="Math.abs(box.end.y - box.start.y)" />
      </g>
    </svg>
    <div v-if="!nodes.length" class="canvas-empty"><slot /></div>
    <div class="canvas-controls" aria-label="Controles de zoom">
      <button type="button" aria-label="Alejar" title="Alejar" @click="zoom(1 / 1.2)"><Minus :size="16" /></button>
      <button type="button" class="zoom-value" aria-label="Restablecer zoom" title="Restablecer zoom" @click="reset">{{ Math.round(viewport.zoom * 100) }} %</button>
      <button type="button" aria-label="Acercar" title="Acercar" @click="zoom(1.2)"><Plus :size="16" /></button>
      <button type="button" aria-label="Ajustar a pantalla" title="Ajustar a pantalla" @click="fit"><Expand :size="16" /></button>
    </div>
  </div>
</template>
