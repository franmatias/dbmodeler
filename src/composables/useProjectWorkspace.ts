import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { readProjectState } from '../services/storage'
import { useProjectStore } from '../stores/project'

export function useProjectWorkspace(id: () => string) {
  const store = useProjectStore()
  const loading = ref(true)
  const error = ref('')
  watch(id, (projectId, _, cleanup) => {
    let active = true
    cleanup(() => { active = false })
    loading.value = true
    error.value = ''
    store.open(undefined)
    void readProjectState(projectId).then((record) => {
      if (!active) return
      store.open(record?.document, record?.checkpoint)
      if (!record) error.value = 'No se encontró el proyecto.'
    }).catch(() => { if (active) error.value = 'No se pudo abrir el proyecto.' })
      .finally(() => { if (active) loading.value = false })
  }, { immediate: true })
  async function flush() { await store.flush(); return store.status !== 'error' }
  onBeforeRouteLeave(flush)
  onBeforeRouteUpdate((to, from) => to.params.id !== from.params.id ? flush() : true)
  function visibility() { if (document.visibilityState === 'hidden') void store.flush() }
  function unload(event: BeforeUnloadEvent) {
    if (store.status !== 'saved') { event.preventDefault(); event.returnValue = true }
  }
  onMounted(() => {
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('beforeunload', unload)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('beforeunload', unload)
  })
  return { store, loading, error }
}
