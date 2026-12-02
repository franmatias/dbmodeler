
import { openDB, type DBSchema } from 'idb'
import type { ProjectFile } from '../domain/model/project'

interface StorageSchema extends DBSchema {
  projects: {
    key: string
    value: { id: string; updatedAt: string; document: ProjectFile; checkpoint?: ProjectFile }
    indexes: { 'by-date': string }
  }
}

let opening: ReturnType<typeof connect> | undefined
function connect() {
  return openDB<StorageSchema>('dbmodeler', 1, {
    upgrade(db) {
      db.createObjectStore('projects', { keyPath: 'id' }).createIndex('by-date', 'updatedAt')
    },
  })
}
async function database() {
  opening ??= connect()
  try { return await opening } catch (error) {
    opening = undefined
    throw error
  }
}

export async function listProjects() {
  const projects = await (await database()).getAllFromIndex('projects', 'by-date')
  return projects.reverse().map(({ document }) => document)
}

export async function readProject(id: string) {
  return (await readProjectState(id))?.document
}

export async function readProjectState(id: string) {
  return (await database()).get('projects', id)
}

export async function writeProject(document: ProjectFile) {
  const { id, updatedAt } = document.project
  const transaction = (await database()).transaction('projects', 'readwrite')
  const previous = await transaction.store.get(id)
  await Promise.all([transaction.store.put({ id, updatedAt, document, checkpoint: previous?.checkpoint }), transaction.done])
}

export async function writeCheckpoint(checkpoint: ProjectFile) {
  const id = checkpoint.project.id
  const transaction = (await database()).transaction('projects', 'readwrite')
  const previous = await transaction.store.get(id)
  const record = previous ?? { id, updatedAt: checkpoint.project.updatedAt, document: checkpoint }
  await Promise.all([transaction.store.put({ ...record, checkpoint }), transaction.done])
}

export async function deleteProject(id: string) {
  await (await database()).delete('projects', id)
}
