<script setup lang="ts">
import { computed, ref } from 'vue'
import { diagramBounds, type Box, type Point } from '../domain/layout'
const props = defineProps<{ items: (Box & { id: string })[]; viewport: Box }>()
const emit = defineEmits<{ center: [point: Point] }>()
const svg = ref<SVGSVGElement>()
const bounds = computed(() => diagramBounds(props.items, 20))
const viewBox = computed(() => Object.values(bounds.value).join(' '))

function move(event: PointerEvent) {
  const matrix = svg.value?.getScreenCTM()
  if (matrix) emit('center', new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()))
}
function start(event: PointerEvent) {
  if (event.button !== 0) return
  svg.value?.setPointerCapture(event.pointerId)
  move(event)
}
function key(event: KeyboardEvent) {
  const { x, y, width, height } = props.viewport
  const shifts: Record<string, Point> = { ArrowLeft: { x: -width / 5, y: 0 }, ArrowRight: { x: width / 5, y: 0 },
    ArrowUp: { x: 0, y: -height / 5 }, ArrowDown: { x: 0, y: height / 5 } }
  const shift = shifts[event.key]
  if (!shift) return
  event.preventDefault()
  event.stopPropagation()
  emit('center', { x: x + width / 2 + shift.x, y: y + height / 2 + shift.y })
}
</script>

<template>
  <svg v-if="items.length" ref="svg" class="diagram-minimap" :viewBox="viewBox" role="group" tabindex="0"
    aria-label="Minimapa. Pulsa o arrastra para centrar la vista. También puedes usar las flechas."
    @pointerdown="start" @pointermove="svg?.hasPointerCapture($event.pointerId) && move($event)" @keydown="key">
    <rect v-for="item in items" :key="item.id" class="minimap-node"
      :x="item.x" :y="item.y" :width="item.width" :height="item.height" rx="3" />
    <rect class="minimap-viewport" :x="viewport.x" :y="viewport.y" :width="viewport.width" :height="viewport.height" />
  </svg>
</template>
