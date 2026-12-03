
import { computed, shallowRef, ref } from 'vue'
import { defineStore } from 'pinia'
import type { ProjectFile } from '../domain/model/project'
import { writeCheckpoint, writeProject } from '../services/storage'

type Edit = { previous: ProjectFile; next: ProjectFile }

export const useProjectStore = defineStore('project', () => {
  const active = shallowRef<ProjectFile>()
  const past = shallowRef<Edit[]>([])
  const future = shallowRef<Edit[]>([])
  const status = ref<'saved' | 'saving' | 'error'>('saved')
  const checkpoint = shallowRef<ProjectFile>()
  const canUndo = computed(() => past.value.length > 0)
  const canRedo = computed(() => future.value.length > 0)
  const pending = new Map<string, ProjectFile>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let queue = Promise.resolve()

  function flush() {
    clearTimeout(timer)
    const documents = [...pending.entries()]
    pending.clear()
    queue = queue.then(async () => {
      for (const [id, document] of documents) {
        try {
          await writeProject(document)
          if (active.value === document) status.value = 'saved'
        } catch {
          if (!pending.has(id) && active.value === document) {
            pending.set(id, document)
            status.value = 'error'
          }
        }
      }
    })
    return queue
  }

  function open(document: ProjectFile | undefined, saved?: ProjectFile) {
    active.value = document
    checkpoint.value = saved
    past.value = []
    future.value = []
    status.value = 'saved'
  }

  async function saveCheckpoint() {
    const document = active.value
    if (!document) return
    flush()
    const saving = queue.then(async () => {
      if (active.value === document && status.value === 'error') throw new Error('El autoguardado ha fallado.')
      await writeCheckpoint(document)
      if (active.value?.project.id === document.project.id) checkpoint.value = document
    })
    queue = saving.catch(() => {})
    await saving
  }

  function restoreCheckpoint() {
    const document = checkpoint.value
    if (!document) return
    edit((draft) => {
      const { models, diagrams, settings, relationalLayout, normalization } = structuredClone(document)
      Object.assign(draft, { models, diagrams, settings, relationalLayout, normalization })
    })
  }

  function stage(document: ProjectFile) {
    const next = { ...document, project: { ...document.project, updatedAt: new Date().toISOString() } }
    active.value = next
    pending.set(next.project.id, next)
    status.value = 'saving'
    clearTimeout(timer)
    timer = setTimeout(() => { void flush() }, 1000)
  }

  function edit(update: (draft: ProjectFile) => void, historical = true) {
    if (!active.value) return
    const previous = active.value
    const next = structuredClone(previous)
    update(next)
    if (next.relationalLayout?.positions.length) {
      const ids = new Set(next.models.relational?.tables.map(({ id }) => id))
      next.relationalLayout.positions = next.relationalLayout.positions.filter(({ id }) => ids.has(id))
    }
    if (previous.diagrams.some((view) => view.layout?.routes.length)) {
      const erChanged = JSON.stringify(previous.models.er) !== JSON.stringify(next.models.er)
      for (const view of next.diagrams) {
        const old = previous.diagrams.find(({ id }) => id === view.id)
        if (!view.layout?.routes.length || !old?.layout || JSON.stringify(old.layout) !== JSON.stringify(view.layout)) continue
        if (erChanged || JSON.stringify([old.nodes, old.attributeOffsets, old.notes]) !== JSON.stringify([view.nodes, view.attributeOffsets, view.notes])) {
          view.layout.routes = []
        }
      }
    }
    if (JSON.stringify(previous) === JSON.stringify(next)) return
    if (historical) {
      past.value = [...past.value, { previous, next }]
      future.value = []
    }
    stage(next)
  }

  // Viewport and project metadata belong to the current session, not a diagram edit.
  function restore(document: ProjectFile) {
    if (!active.value) return
    const current = active.value
    stage({
      ...document, project: current.project,
      diagrams: document.diagrams.map((diagram) => ({
        ...diagram, viewport: current.diagrams.find(({ id }) => id === diagram.id)?.viewport ?? diagram.viewport,
      })),
    })
  }

  function undo() {
    const change = past.value.at(-1)
    if (!change) return
    past.value = past.value.slice(0, -1)
    future.value = [...future.value, change]
    restore(change.previous)
  }

  function redo() {
    const change = future.value.at(-1)
    if (!change) return
    future.value = future.value.slice(0, -1)
    past.value = [...past.value, change]
    restore(change.next)
  }

  return { active, status, canUndo, canRedo, checkpoint, open, edit, undo, redo, flush, saveCheckpoint, restoreCheckpoint }
})
