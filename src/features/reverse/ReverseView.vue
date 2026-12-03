<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRouter } from 'vue-router'
import { Upload } from 'lucide-vue-next'
import ProjectWorkspace from '../../components/ProjectWorkspace.vue'
import { useProjectWorkspace } from '../../composables/useProjectWorkspace'
import { inspectSql, MAX_SQL_BYTES } from '../../domain/model/reverseSql'
import { inferEr } from '../../domain/model/reverseEr'
import { columnTypeLabel } from '../../domain/model/relational'
import { writeReverseImport } from '../../services/storage'
import { makeReverseDiagram } from './reverseDiagram'

const props = defineProps<{ id: string }>()
const { store, loading, error } = useProjectWorkspace(() => props.id)
const router = useRouter()
const input = ref('')
const preview = shallowRef<ReturnType<typeof inspectSql>>()
const message = ref('')
const confirmed = ref(false)
const applying = ref(false)
const inference = computed(() => {
  const result = preview.value
  if (result && !result.errors.length) return inferEr(result.model)
})
const hasExisting = computed(() => {
  const project = store.active
  if (!project) return false
  if (project.models.relational?.tables.length) return true
  return Boolean(inference.value?.er && (project.models.er.entities.length || project.diagrams.length > 1
    || project.diagrams.some((view) => view.notes?.length)))
})

onBeforeRouteLeave(() => !applying.value)
onBeforeRouteUpdate((to, from) => to.params.id === from.params.id || !applying.value)
const example = `CREATE TABLE autor (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL
);

CREATE TABLE libro (
  id INT NOT NULL PRIMARY KEY,
  titulo VARCHAR(160) NOT NULL,
  id_autor INT NOT NULL,
  CONSTRAINT fk_libro_autor FOREIGN KEY (id_autor)
    REFERENCES autor (id) ON DELETE RESTRICT
);
CREATE INDEX idx_libro_titulo ON libro (titulo);`

watch(input, (sql) => {
  preview.value = undefined
  confirmed.value = false
  message.value = ''
  const project = store.active?.project
  if (project?.id === props.id && project.exerciseKind === 'reverse' && project.reverseSql !== sql) {
    store.edit(({ project }) => { project.reverseSql = sql }, false)
  }
}, { flush: 'sync' })
watch(() => store.active?.project.id, () => { input.value = store.active?.project.reverseSql ?? '' }, { immediate: true })

async function openFile(event: Event) {
  const field = event.target as HTMLInputElement
  const file = field.files?.[0]
  field.value = ''
  if (!file) return
  if (file.size > MAX_SQL_BYTES) { message.value = 'El archivo supera el límite de 1 MiB.'; return }
  const id = props.id
  try {
    const text = await file.text()
    if (props.id === id && !applying.value) { input.value = text; message.value = '' }
  } catch { if (props.id === id) message.value = 'No se pudo leer el archivo.' }
}

function inspect() {
  message.value = ''
  confirmed.value = false
  preview.value = inspectSql(input.value)
}

async function apply() {
  const result = preview.value
  const er = inference.value?.er
  const project = store.active
  const preservePrevious = hasExisting.value
  if (!result || result.errors.length || !project || applying.value || (preservePrevious && !confirmed.value)) return
  applying.value = true
  message.value = ''
  try {
    await store.flush()
    if (store.status === 'error') throw new Error('No se pudo guardar el proyecto actual.')
    const diagrams = er ? [await makeReverseDiagram(project, er)] : project.diagrams
    if (store.active !== project) throw new Error('El proyecto cambió durante la importación.')
    const saved = await writeReverseImport(project, {
      models: { er: er ?? project.models.er, relational: result.model }, diagrams, relationalLayout: undefined,
    }, preservePrevious)
    store.open(saved.document, saved.checkpoint)
    applying.value = false
    await router.push({ name: 'relational', params: { id: project.project.id } })
  } catch (reason) { message.value = (reason as Error).message }
  finally { applying.value = false }
}
</script>
<template>
  <ProjectWorkspace :loading="loading" :error="error">
    <section v-if="store.active" class="rel-editor project-work-panel" aria-label="Ingeniería inversa">
      <div class="rel-section-title"><h2>Ingeniería inversa</h2><button type="button" class="button" :disabled="applying" @click="input = example">Cargar ejemplo SQL</button></div>
      <p class="muted">Pega un script DDL de MySQL o MariaDB, o selecciona un archivo. La importación genera el esquema relacional y un diagrama Entidad–relación editable. También admite construcciones compatibles de otros dialectos.</p>
      <details v-if="input === example" open class="reverse-warnings">
        <summary>Enunciado del ejemplo de autores y libros</summary>
        <p>Un catálogo registra el nombre de cada autor y el título de cada libro. Cada libro tiene un único autor obligatorio en este ejercicio. Un autor puede estar registrado aunque todavía no se haya catalogado ningún libro suyo. Distintos libros pueden compartir título.</p>
        <p>Antes de importar, identifica ambas claves primarias y la columna que conecta las tablas. Comprueba qué sucede si se intenta borrar un autor con libros y qué papel cumple el índice de títulos. Al revisar el resultado, verifica que se admiten varios libros del mismo autor.</p>
      </details>
      <details v-if="store.active.project.exerciseKind === 'reverse' && store.active.project.description" open class="reverse-warnings">
        <summary>Enunciado del ejercicio</summary>
        <p v-for="(paragraph, index) in store.active.project.description.split('\n\n')" :key="index">{{ paragraph }}</p>
      </details>
      <form class="project-work-panel" @submit.prevent="inspect">
        <label class="field">Script SQL<textarea v-model="input" class="reverse-sql" rows="11" :maxlength="MAX_SQL_BYTES" :disabled="applying"
          placeholder="CREATE TABLE …" spellcheck="false" /></label>
        <div class="actions">
          <label class="button file-button"><Upload :size="16" />Abrir archivo SQL<input type="file" accept=".sql,.ddl,.txt,text/plain" :disabled="applying" @change="openFile" /></label>
          <button type="submit" class="button primary" :disabled="!input.trim() || applying">Previsualizar importación</button>
        </div>
      </form>
      <p v-if="message" class="alert" role="alert">{{ message }}</p>
      <template v-if="preview">
        <section v-if="preview.errors.length" class="alert" role="alert"><h3>Revisa el script</h3>
          <ul><li v-for="(problem, index) in preview.errors" :key="index">{{ problem }}</li></ul>
        </section>
        <details v-if="preview.warnings.length" open class="reverse-warnings">
          <summary>Avisos de importación ({{ preview.warnings.length }})</summary>
          <ul><li v-for="(warning, index) in preview.warnings" :key="index">{{ warning }}</li></ul>
        </details>
        <template v-if="!preview.errors.length">
          <section aria-label="Vista previa del esquema">
            <h3 class="reverse-title">{{ preview.model.tables.length }} tablas detectadas</h3>
            <ul class="conversion-tables">
              <li v-for="table in preview.model.tables" :key="table.id">
                <strong>{{ table.name }}</strong>
                <span v-for="column in table.columns" :key="column.id" class="conversion-column">
                  {{ column.name }} <small>{{ columnTypeLabel(column.type) }}</small>
                  <small v-if="table.primaryKey.includes(column.id)"> · PK</small>
                  <small v-if="table.foreignKeys.some((key) => key.columns.includes(column.id))"> · FK</small>
                </span>
                <small class="muted">{{ table.foreignKeys.length }} claves foráneas · {{ table.indexes.length }} índices</small>
              </li>
            </ul>
          </section>
          <section v-if="inference?.er" aria-label="Vista previa del modelo Entidad–relación">
            <h3 class="reverse-title">Modelo Entidad–relación</h3>
            <p>{{ inference.er.entities.length }} {{ inference.er.entities.length === 1 ? 'entidad' : 'entidades' }}
              y {{ inference.er.relationships.length }} {{ inference.er.relationships.length === 1 ? 'relación' : 'relaciones' }}.
              <span v-if="inference.bridgeCount">Se han interpretado {{ inference.bridgeCount }} tablas intermedias como relaciones N:M.</span>
            </p>
            <p class="muted">Las claves y la nulabilidad sirven para deducir las cardinalidades iniciales. Revisa las jerarquías y otras reglas de negocio al abrir el diagrama.</p>
          </section>
          <p v-else-if="inference?.error" class="alert" role="status">{{ inference.error }} Puedes importar solo el esquema relacional.</p>
          <label v-if="hasExisting" class="check">
            <input v-model="confirmed" type="checkbox" :disabled="applying" />
            {{ inference?.er ? 'Reemplazar los modelos actuales y guardar una copia anterior' : 'Reemplazar el esquema relacional actual y guardar una copia anterior' }}
          </label>
          <div><button type="button" class="button primary" :disabled="applying || (hasExisting && !confirmed)" @click="apply">
            {{ applying ? 'Importando…' : inference?.er ? 'Importar a Relacional y Entidad–relación' : 'Importar solo a Relacional' }}
          </button></div>
        </template>
      </template>
    </section>
  </ProjectWorkspace>
</template>
