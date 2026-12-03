<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Upload } from 'lucide-vue-next'
import ProjectWorkspace from '../../components/ProjectWorkspace.vue'
import { useProjectWorkspace } from '../../composables/useProjectWorkspace'
import { inspectSql, MAX_SQL_BYTES } from '../../domain/model/reverseSql'
import { columnTypeLabel } from '../../domain/model/relational'
import { writeRelationalBackup } from '../../services/storage'

const props = defineProps<{ id: string }>()
const { store, loading, error } = useProjectWorkspace(() => props.id)
const router = useRouter()
const input = ref('')
const preview = shallowRef<ReturnType<typeof inspectSql>>()
const message = ref('')
const confirmed = ref(false)
const applying = ref(false)
const hasExisting = computed(() => !!store.active?.models.relational?.tables.length)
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

watch(input, () => { preview.value = undefined; confirmed.value = false; message.value = '' }, { flush: 'sync' })
watch(() => props.id, () => { input.value = ''; preview.value = undefined; confirmed.value = false; message.value = '' })

async function openFile(event: Event) {
  const field = event.target as HTMLInputElement
  const file = field.files?.[0]
  field.value = ''
  if (!file) return
  if (file.size > MAX_SQL_BYTES) { message.value = 'El archivo supera el límite de 1 MiB.'; return }
  const id = props.id
  try {
    const text = await file.text()
    if (props.id === id) { input.value = text; message.value = '' }
  } catch { if (props.id === id) message.value = 'No se pudo leer el archivo.' }
}

function inspect() {
  message.value = ''
  confirmed.value = false
  preview.value = inspectSql(input.value)
}

async function apply() {
  const result = preview.value
  const project = store.active
  if (!result || result.errors.length || !project || applying.value || (hasExisting.value && !confirmed.value)) return
  applying.value = true
  message.value = ''
  try {
    const existing = project.models.relational
    if (existing?.tables.length) {
      await store.flush()
      if (store.status === 'error') throw new Error('No se pudo guardar el esquema actual.')
      await writeRelationalBackup(project.project.id, existing)
      if (store.active !== project) throw new Error('El proyecto cambió durante la importación.')
    }
    store.edit((document) => {
      document.models.relational = result.model
      delete document.relationalLayout
    })
    await store.flush()
    if (store.status === 'error') throw new Error('No se pudo guardar el esquema importado. Usa Reintentar para guardar los cambios.')
    await router.push({ name: 'relational', params: { id: project.project.id } })
  } catch (reason) { message.value = (reason as Error).message }
  finally { applying.value = false }
}
</script>
<template>
  <ProjectWorkspace :loading="loading" :error="error">
    <section v-if="store.active" class="rel-editor project-work-panel" aria-label="Ingeniería inversa">
      <div class="rel-section-title"><h2>Ingeniería inversa</h2><button type="button" class="button" :disabled="applying" @click="input = example">Cargar ejemplo SQL</button></div>
      <p class="muted">Pega un script DDL de MySQL o MariaDB, o selecciona un archivo. El navegador analiza las definiciones y genera un esquema relacional editable. También admite las construcciones compatibles de otros dialectos.</p>
      <details v-if="input === example" open class="reverse-warnings">
        <summary>Enunciado del ejemplo de autores y libros</summary>
        <p>Un catálogo registra el nombre de cada autor y el título de cada libro. Cada libro tiene un único autor obligatorio en este ejercicio. Un autor puede estar registrado aunque todavía no se haya catalogado ningún libro suyo. Distintos libros pueden compartir título.</p>
        <p>Antes de importar, identifica ambas claves primarias y la columna que conecta las tablas. Comprueba qué sucede si se intenta borrar un autor con libros y qué papel cumple el índice de títulos. Al revisar el resultado, verifica que se admiten varios libros del mismo autor.</p>
      </details>
      <form class="project-work-panel" @submit.prevent="inspect">
        <label class="field">Script SQL<textarea v-model="input" class="reverse-sql" rows="11" :disabled="applying"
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
          <label v-if="hasExisting" class="check">
            <input v-model="confirmed" type="checkbox" :disabled="applying" /> Reemplazar el esquema relacional actual y guardar una copia anterior
          </label>
          <div><button type="button" class="button primary" :disabled="applying || (hasExisting && !confirmed)" @click="apply">
            {{ applying ? 'Importando…' : 'Importar a Relacional' }}
          </button></div>
        </template>
      </template>
    </section>
  </ProjectWorkspace>
</template>
