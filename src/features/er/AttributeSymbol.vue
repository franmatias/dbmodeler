<script setup lang="ts">
import type { Attribute } from '../../domain/model/project'

defineProps<{
  attribute: Pick<Attribute, 'kind' | 'isKey' | 'isUnique' | 'isMultivalued' | 'isOptional'>
  label: string
  compact?: boolean
}>()
</script>

<template>
  <template v-if="compact">
    <rect x="-63" y="-13" width="126" height="26" fill="transparent" />
    <circle class="attribute-circle" :class="{ derived: attribute.kind === 'derived' }" cx="-51" r="8" />
    <circle v-if="attribute.isMultivalued" class="attribute-circle inner-symbol" cx="-51" r="5" />
    <path v-if="attribute.kind === 'composite'" class="attribute-glyph compound-glyph" d="M -55 0 H -51 M -51 -3 V 3 M -51 -3 H -47 M -51 3 H -47" />
    <path v-else-if="attribute.isKey" class="attribute-glyph key-glyph" d="M -51 0 A 2 2 0 1 1 -55 0 A 2 2 0 0 1 -51 0 H -47 V 2" />
    <circle v-else-if="attribute.isUnique" class="attribute-value-dot" cx="-51" r="2" />
  </template>
  <template v-else>
    <ellipse rx="63" ry="20" :class="{ derived: attribute.kind === 'derived' }" />
    <ellipse v-if="attribute.isMultivalued" rx="58" ry="15" class="inner-symbol" />
  </template>
  <text :class="{ 'key-attribute': attribute.isKey, 'attribute-name': compact }" :x="compact ? -38 : 0"
    ><tspan>{{ label }}</tspan><tspan v-if="attribute.isOptional" class="attribute-optional">?</tspan><tspan v-if="attribute.isUnique" class="attribute-unique"> · U</tspan></text>
</template>
