<script setup lang="ts">
import { computed, ref, shallowRef, toRaw, useId, watch } from 'vue'
import { Expand, Minus, Plus } from 'lucide-vue-next'
import { columnTypeLabel, type RelationalModel } from '../../domain/model/relational'
import type { RelationalLayout } from './layout'
import { HEADER, ROW } from './geometry'

const props = defineProps<{ model: RelationalModel; selected?: string }>()
const emit = defineEmits<{ select: [id: string] }>()
const svg = ref<SVGSVGElement>()
const data = shallowRef<RelationalLayout>()
const error = ref(false)
const loading = ref(false)
const marker = useId()
const camera = ref({ x: 0, y: 0, width: 1, height: 1 })
const viewBox = computed(() => Object.values(camera.value).join(' '))
const names = computed(() => new Map(props.model.tables.flatMap((table) =>
  table.columns.map((column) => [column.id, `${table.name}.${column.name}`]))))
const tables = computed(() => {
  const current = new Map(props.model.tables.map((table) => [table.id, table]))
  return data.value?.tables.flatMap((position) => {
    const table = current.get(position.id)
    if (!table) return []
    const foreign = new Set(table.foreignKeys.flatMap(({ columns }) => columns))
    const unique = new Set([...table.uniques, ...table.indexes.filter(({ unique }) => unique)]
      .filter(({ columns }) => columns.length === 1).map(({ columns }) => columns[0]))
    return [{ ...position, name: table.name, columns: table.columns.map((column) => ({
      ...column, typeLabel: columnTypeLabel(column.type), pk: table.primaryKey.includes(column.id), fk: foreign.has(column.id), unique: unique.has(column.id),
    })) }]
  }) ?? []
})

watch(() => props.model, (model, _, cleanup) => {
  error.value = false
  if (!model.tables.length) { data.value = undefined; loading.value = false; return }
  loading.value = true
  let worker: Worker | undefined
  function finish(layout?: RelationalLayout) {
    worker?.terminate()
    loading.value = false
    if (!layout) { error.value = true; return }
    data.value = layout
    fit()
  }
  try {
    worker = new Worker(new URL('../er/layout.worker.ts', import.meta.url), { type: 'module' })
    cleanup(() => worker?.terminate())
    worker.onmessage = (event: MessageEvent<RelationalLayout | null>) => finish(event.data ?? undefined)
    worker.onerror = () => finish()
    worker.postMessage({ model: toRaw(model) })
  } catch { finish() }
}, { immediate: true })

function fit() {
  if (!data.value) return
  camera.value = { x: -18, y: -18, width: data.value.width + 36, height: data.value.height + 36 }
}

function world(clientX: number, clientY: number) {
  const transform = svg.value?.getScreenCTM()
  return transform ? new DOMPoint(clientX, clientY).matrixTransform(transform.inverse()) : undefined
}

function zoom(factor: number, anchor?: DOMPoint) {
  const current = camera.value
  const width = current.width * factor
  if (!data.value || width < 100 || width > (data.value.width + 36) * 5) return
  const at = anchor ?? { x: current.x + current.width / 2, y: current.y + current.height / 2 }
  camera.value = { x: at.x - (at.x - current.x) * factor, y: at.y - (at.y - current.y) * factor, width, height: current.height * factor }
}

let drag: { id: number; x: number; y: number; inverse: DOMMatrix; camera: typeof camera.value } | undefined
function startPan(event: PointerEvent) {
  if (event.button !== 0 || drag) return
  const inverse = svg.value?.getScreenCTM()?.inverse()
  if (!inverse) return
  svg.value?.setPointerCapture(event.pointerId)
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, inverse, camera: camera.value }
}

function pan(event: PointerEvent) {
  if (!drag || drag.id !== event.pointerId) return
  const from = new DOMPoint(drag.x, drag.y).matrixTransform(drag.inverse)
  const to = new DOMPoint(event.clientX, event.clientY).matrixTransform(drag.inverse)
  camera.value = { ...drag.camera, x: drag.camera.x + from.x - to.x, y: drag.camera.y + from.y - to.y }
}

function stopPan(event: PointerEvent) { if (drag?.id === event.pointerId) drag = undefined }
function short(text: string, limit: number) { return text.length > limit ? text.slice(0, limit - 1) + '…' : text }
</script>

<template>
  <section class="rel-diagram" aria-label="Diagrama relacional">
    <header class="rel-section-title">
      <h3>Diagrama relacional</h3>
      <div class="actions">
        <button type="button" class="icon-button" aria-label="Alejar diagrama" :disabled="!data" @click="zoom(1.25)"><Minus :size="17" /></button>
        <button type="button" class="icon-button" aria-label="Acercar diagrama" :disabled="!data" @click="zoom(.8)"><Plus :size="17" /></button>
        <button type="button" class="button small" :disabled="!data" @click="fit"><Expand :size="15" /> Ajustar diagrama</button>
      </div>
    </header>
    <p v-if="error" class="alert" role="alert">No se pudo organizar el diagrama.</p>
    <p v-else-if="loading && !data" class="muted" role="status">Organizando las tablas…</p>
    <svg v-if="data" ref="svg" :viewBox="viewBox" role="group" aria-label="Lienzo relacional" class="rel-diagram-canvas"
      @pointerdown="startPan" @pointermove="pan" @pointerup="stopPan" @pointercancel="stopPan" @lostpointercapture="stopPan"
      @wheel.prevent="zoom($event.deltaY < 0 ? .9 : 1.1, world($event.clientX, $event.clientY))">
      <defs>
        <marker :id="marker" markerWidth="6" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="userSpaceOnUse">
          <path d="M 0 0 L 6 3.5 L 0 7 Z" fill="var(--accent)" />
        </marker>
      </defs>
      <path v-for="link in data.links" :key="link.id" class="rel-fk-link"
        :class="{ 'is-related': selected === link.sourceTable || selected === link.targetTable }"
        :d="link.path" :marker-end="`url(#${marker})`"
        :data-from="link.from" :data-to="link.to">
        <title>{{ names.get(link.from) }} → {{ names.get(link.to) }}</title>
      </path>
      <g v-for="table in tables" :key="table.id" class="rel-diagram-table" :transform="`translate(${table.x} ${table.y})`"
        :aria-label="`Seleccionar tabla ${table.name} en el diagrama`" :aria-pressed="selected === table.id" role="button" tabindex="0"
        @pointerdown.stop @click="emit('select', table.id)" @keydown.enter.prevent="emit('select', table.id)"
        @keydown.space.prevent="emit('select', table.id)">
        <rect class="rel-diagram-card" :width="table.width" :height="table.height" rx="7" />
        <path class="rel-diagram-header" :d="`M 7 0 H ${table.width - 7} Q ${table.width} 0 ${table.width} 7 V ${HEADER} H 0 V 7 Q 0 0 7 0 Z`" />
        <text class="rel-diagram-name" x="12" :y="HEADER / 2">{{ short(table.name, 28) }}</text>
        <g v-for="(column, index) in table.columns" :key="column.id" class="rel-diagram-column"
          :transform="`translate(0 ${HEADER + index * ROW})`">
          <title>{{ column.name }} · {{ column.typeLabel }}</title>
          <line :x2="table.width" />
          <text class="rel-column-key" x="8" :y="ROW / 2">{{ [column.pk ? 'PK' : '', column.fk ? 'FK' : '', column.unique && !column.pk ? 'U' : ''].filter(Boolean).join('·') }}</text>
          <text x="54" :y="ROW / 2">{{ short(column.name, 20) }}</text>
          <text class="rel-column-type" :x="table.width - 8" :y="ROW / 2">{{ column.typeLabel }}</text>
        </g>
      </g>
    </svg>
    <p class="muted rel-diagram-key">PK · Clave primaria &nbsp; FK · Clave foránea &nbsp; U · Única</p>
  </section>
</template>
