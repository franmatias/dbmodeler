
<script setup lang="ts">
import { Plus, X } from 'lucide-vue-next'
import { logicalTypes, type Attribute } from '../../domain/model/project'
const props = defineProps<{ attribute: Attribute; level?: number; selected?: string }>()
const emit = defineEmits<{
  change: [id: string, patch: Partial<Attribute>]; remove: [id: string]; add: [parent: string]
}>()
const types = { text: 'Texto', integer: 'Entero', decimal: 'Decimal', date: 'Fecha', datetime: 'Fecha y hora', boolean: 'Booleano' }
function input(event: Event) { return event.target as HTMLInputElement }
function changeName(event: Event) {
  const field = input(event)
  const name = field.value.trim()
  if (name) emit('change', props.attribute.id, { name })
  else field.value = props.attribute.name
}
</script>

<template>
  <div class="attribute-editor" :class="{ 'attribute-highlight': selected === attribute.id }">
    <div class="attribute-title">
      <input :value="attribute.name" aria-label="Nombre del atributo" maxlength="120" @change="changeName" />
      <button type="button" class="icon-button" :aria-label="`Eliminar atributo ${attribute.name}`" @click="emit('remove', attribute.id)"><X :size="15" /></button>
    </div>
    <div class="field-pair">
      <label class="field">Clase<select :value="attribute.kind"
        @change="emit('change', attribute.id, { kind: input($event).value as Attribute['kind'] })">
        <option value="simple">Simple</option><option value="composite">Compuesto</option><option value="derived">Derivado</option>
      </select></label>
      <label v-if="attribute.kind !== 'composite'" class="field">Tipo lógico<select :value="attribute.dataType ?? ''"
        @change="emit('change', attribute.id, { dataType: (input($event).value || undefined) as Attribute['dataType'] })">
        <option value="">Sin tipo</option><option v-for="type in logicalTypes" :key="type" :value="type">{{ types[type] }}</option>
      </select></label>
    </div>
    <div class="checks">
      <label><input type="checkbox" :checked="attribute.isKey" @change="emit('change', attribute.id, { isKey: input($event).checked })" /> Clave</label>
      <label><input type="checkbox" :checked="attribute.isUnique" @change="emit('change', attribute.id, { isUnique: input($event).checked })" /> Único</label>
      <label><input type="checkbox" :checked="attribute.isMultivalued" @change="emit('change', attribute.id, { isMultivalued: input($event).checked })" /> Multivaluado</label>
      <label><input type="checkbox" :checked="attribute.isOptional" @change="emit('change', attribute.id, { isOptional: input($event).checked })" /> Opcional</label>
    </div>
    <template v-if="attribute.kind === 'composite'">
      <div v-if="attribute.children?.length" class="attribute-children">
        <AttributeFields v-for="child in attribute.children" :key="child.id" :attribute="child" :level="(level ?? 0) + 1" :selected="selected"
          @change="(id, patch) => emit('change', id, patch)" @remove="emit('remove', $event)" @add="emit('add', $event)" />
      </div>
      <button v-if="(level ?? 0) < 6" type="button" class="button small" @click="emit('add', attribute.id)"><Plus :size="14" /> Subatributo</button>
    </template>
  </div>
</template>
