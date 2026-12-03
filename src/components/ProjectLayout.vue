<script setup lang="ts">
import { computed, provide, shallowRef, watch } from 'vue'
import { ArrowLeft, Database, Download } from 'lucide-vue-next'
import ProjectTabs from './ProjectTabs.vue'
import ThemePicker from './ThemePicker.vue'
import QuickHelp from '../features/er/QuickHelp.vue'
import { filename, type ProjectFile } from '../domain/model/project'
import { es } from '../i18n/es'
import { download } from '../services/download'
import { readProject } from '../services/storage'
import { useProjectStore } from '../stores/project'
import DiagramSettings from '../features/er/DiagramSettings.vue'
import { diagramSettingsKey, type HeaderDiagramSettings } from './projectHeader'

const props = defineProps<{ id: string }>()
const store = useProjectStore()
const cached = shallowRef<ProjectFile>()
const diagramSettings = shallowRef<HeaderDiagramSettings>()
provide(diagramSettingsKey, diagramSettings)
const active = computed(() => store.active?.project.id === props.id ? store.active : undefined)
const document = computed(() => active.value ?? cached.value)

watch(() => props.id, (id, _, invalidate) => {
  let current = true
  invalidate(() => { current = false })
  cached.value = active.value
  const initial = cached.value
  void readProject(id).then((project) => {
    if (current && cached.value === initial) cached.value = project
  }).catch(() => { /* The active view displays the loading error. */ })
}, { immediate: true })
watch(active, (project) => { if (project) cached.value = project })

async function exportJson() {
  const project = active.value ?? await readProject(props.id)
  if (!project || project.project.id !== props.id) return
  download(new Blob([JSON.stringify(project, null, 2)], { type: 'application/vnd.dbmodeler+json' }), filename(project.project.name) + '.dbm.json')
}
</script>
<template>
  <div class="editor-page">
    <header class="topbar">
      <div class="editor-identity">
        <RouterLink class="icon-button back" to="/projects" aria-label="Mis proyectos" title="Mis proyectos"><ArrowLeft :size="19" /></RouterLink>
        <span class="brand-icon"><Database :size="17" /></span>
        <h1>{{ document?.project.name ?? 'DBModeler' }}</h1>
        <span v-if="document" class="save-state" :data-state="active ? store.status : 'saved'" role="status"><i />{{ es[active ? store.status : 'saved'] }}</span>
      </div>
      <div class="actions project-header-actions">
        <button v-if="active && store.status === 'error'" type="button" class="button small" @click="store.flush()">Reintentar</button>
        <button v-if="document" type="button" class="button export-button" :aria-label="es.export" @click="exportJson"><Download :size="16" /><span>{{ es.export }}</span></button>
        <QuickHelp />
        <ThemePicker />
        <DiagramSettings v-if="diagramSettings" :appearance="diagramSettings.appearance" @apply="diagramSettings.apply" />
      </div>
    </header>
    <ProjectTabs :id="id" />
    <main class="project-view"><RouterView /></main>
  </div>
</template>
