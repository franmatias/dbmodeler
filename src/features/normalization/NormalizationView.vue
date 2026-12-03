<script setup lang="ts">
import { computed, shallowRef, ref, watch } from 'vue'
import ProjectWorkspace from '../../components/ProjectWorkspace.vue'
import { useProjectWorkspace } from '../../composables/useProjectWorkspace'
import { analyzeNormalization, MAX_NORMALIZATION_ATTRIBUTES, type NormalizationExercise } from '../../domain/model/normalization'

const props = defineProps<{ id: string }>()
const { store, loading, error } = useProjectWorkspace(() => props.id)
const blank: NormalizationExercise = { relation: '', attributes: '', dependencies: '', atomic: null }
const exercise = computed(() => store.active?.normalization ?? blank)
const tables = computed(() => store.active?.models.relational?.tables ?? [])
const tableId = ref('')
const result = shallowRef<ReturnType<typeof analyzeNormalization>>()
const snapshot = ref('')
const problem = ref('')
const seed = ref('')
const closureResult = ref<string>()
const closureError = ref('')
const stale = computed(() => !!result.value && snapshot.value !== JSON.stringify(exercise.value))
watch(() => props.id, () => { result.value = undefined; problem.value = ''; closureResult.value = undefined; tableId.value = '' })

function update(patch: Partial<NormalizationExercise>) {
  problem.value = ''
  store.edit((document) => { document.normalization = { ...exercise.value, ...patch } }, false)
}

function useTable() {
  const table = tables.value.find(({ id }) => id === tableId.value)
  if (!table) return
  update({ relation: table.name, attributes: table.columns.map(({ name }) => name).join(', '), dependencies: '', atomic: null, description: undefined })
}

function demo() {
  update({ relation: 'Matrícula', attributes: 'alumno, asignatura, nombre_alumno, aula, edificio, nota',
    description: 'Un centro guarda una fila por pareja de alumno y asignatura en un único periodo. El identificador de alumno determina su nombre. Cada asignatura de este ejemplo tiene un aula asignada y cada aula está en un edificio. La nota depende de la pareja de alumno y asignatura. Cada campo contiene un solo valor.\n\nCalcula el cierre de alumno y el de asignatura por separado. Busca una combinación que determine toda la fila. Identifica las dependencias parciales y transitivas y explica qué se repetiría si cien alumnos cursaran la misma asignatura. Finalmente, comprueba que la descomposición a 3FN permite recuperar el nombre, la nota y el edificio de una matrícula.',
    dependencies: 'alumno → nombre_alumno\nasignatura → aula\naula → edificio\nalumno, asignatura → nota', atomic: true })
  analyze()
}

function analyze() {
  problem.value = ''
  closureResult.value = undefined
  closureError.value = ''
  seed.value = ''
  try {
    result.value = analyzeNormalization(exercise.value)
    snapshot.value = JSON.stringify(exercise.value)
  } catch (reason) {
    result.value = undefined
    problem.value = (reason as Error).message
  }
}

function calculate() {
  closureError.value = ''
  closureResult.value = undefined
  try { if (result.value) closureResult.value = list(result.value.closureFor(seed.value)) }
  catch (reason) { closureError.value = (reason as Error).message }
}
const list = (items: string[]) => items.join(', ') || '∅'
const label = (item: { left: string[]; right: string[] }) => `${list(item.left)} → ${list(item.right)}`
</script>
<template>
  <ProjectWorkspace :loading="loading" :error="error">
    <section v-if="store.active" class="rel-editor project-work-panel" aria-label="Analizador de normalización">
      <div class="rel-section-title"><h2>Normalización</h2><button type="button" class="button" @click="demo">Cargar ejemplo de matrícula</button></div>
      <p class="muted">Declara las dependencias funcionales de una relación para encontrar sus claves candidatas, comprobar las formas normales y ensayar una descomposición a 3FN.</p>
      <details v-if="exercise.description" open class="reverse-warnings">
        <summary>Enunciado del ejemplo de matrícula</summary>
        <p v-for="paragraph in exercise.description.split('\n\n')" :key="paragraph" class="normalization-example-paragraph">{{ paragraph }}</p>
      </details>
      <div v-if="tables.length" class="normalization-import">
        <label class="field">Tabla del esquema relacional
          <select v-model="tableId"><option value="">Selecciona una tabla</option><option v-for="table in tables" :key="table.id" :value="table.id">{{ table.name }}</option></select>
        </label>
        <button type="button" class="button" :disabled="!tableId" @click="useTable">Usar sus columnas</button>
      </div>
      <form class="project-work-panel" @submit.prevent="analyze">
        <div class="field-pair">
          <label class="field">Nombre de la relación<input maxlength="120" :value="exercise.relation" @input="update({ relation: ($event.target as HTMLInputElement).value })" /></label>
          <label class="field">Valores atómicos (1FN)
            <select :value="exercise.atomic === null ? '' : String(exercise.atomic)"
              @change="update({ atomic: ($event.target as HTMLSelectElement).value === '' ? null : ($event.target as HTMLSelectElement).value === 'true' })">
              <option value="">Sin verificar</option><option value="true">Sí, cada celda contiene un valor atómico</option><option value="false">No, existen grupos repetidos o valores no atómicos</option>
            </select>
          </label>
        </div>
        <label class="field">Atributos<input maxlength="2000" :value="exercise.attributes" placeholder="alumno, asignatura, nota"
          @input="update({ attributes: ($event.target as HTMLInputElement).value })" /></label>
        <label class="field">Dependencias funcionales<textarea rows="5" maxlength="12000" :value="exercise.dependencies"
          placeholder="alumno, asignatura → nota" @input="update({ dependencies: ($event.target as HTMLTextAreaElement).value })" /></label>
        <p class="muted">Separa los atributos con comas. Admite hasta {{ MAX_NORMALIZATION_ATTRIBUTES }} por relación. Escribe una dependencia por línea, con → o -&gt;.</p>
        <div><button type="submit" class="button primary">Analizar normalización</button></div>
      </form>
      <p v-if="problem" class="alert" role="alert">{{ problem }}</p>
      <p v-if="stale" class="alert" role="status">Los datos han cambiado. Vuelve a analizar la relación.</p>
      <template v-if="result && !stale">
        <div class="normalization-results">
          <section><h3>Claves candidatas</h3><ul><li v-for="(key, index) in result.keys" :key="index">{{ list(key) }}</li></ul>
            <p class="muted">Atributos primos · {{ list(result.prime) }}</p>
          </section>
          <section><h3>Cobertura mínima</h3><ul><li v-for="(item, index) in result.minimal" :key="index">{{ label(item) }}</li></ul>
            <p v-if="!result.minimal.length" class="muted">Sin dependencias no triviales.</p>
          </section>
          <section><h3>Formas normales</h3>
            <dl class="normalization-forms">
              <div><dt>1FN</dt><dd>{{ exercise.atomic === null ? 'Sin verificar' : exercise.atomic ? 'Atomicidad confirmada' : 'No cumple' }}</dd></div>
              <div v-for="form in [{ name: '2FN', failures: result.second }, { name: '3FN', failures: result.third }, { name: 'BCNF', failures: result.bcnf }]" :key="form.name">
                <dt>{{ form.name }}</dt><dd>{{ form.failures.length ? 'Incumplimiento · ' + form.failures.map(label).join(' / ') : 'Sin incumplimientos por dependencias' }}</dd>
              </div>
            </dl>
            <p v-if="exercise.atomic !== true" class="muted">La comprobación de las formas superiores presupone que los valores son atómicos.</p>
          </section>
          <section><h3>Descomposición propuesta a 3FN</h3><ol>
            <li v-for="(part, index) in result.decomposition" :key="index">{{ exercise.relation || 'R' }}{{ index + 1 }} ({{ list(part) }})</li>
          </ol></section>
        </div>
        <form class="normalization-import" @submit.prevent="calculate">
          <label class="field">Cierre de atributos<input v-model="seed" placeholder="alumno, asignatura" /></label>
          <button type="submit" class="button">Calcular cierre</button>
        </form>
        <p v-if="closureError" class="alert" role="alert">{{ closureError }}</p>
        <p v-if="closureResult" class="rel-notice" role="status">{{ seed || '∅' }}⁺ = { {{ closureResult }} }</p>
      </template>
    </section>
  </ProjectWorkspace>
</template>
