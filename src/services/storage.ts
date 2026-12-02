
import { openDB, type DBSchema } from 'idb'
import type { ProjectFile } from '../domain/model/project'

interface StorageSchema extends DBSchema {
  projects: {
    key: string
    value: { id: string; updatedAt: string; document: ProjectFile }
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
  return (await (await database()).get('projects', id))?.document
}

export async function writeProject(document: ProjectFile) {
  const { id, updatedAt } = document.project
  await (await database()).put('projects', { id, updatedAt, document })
}

export async function deleteProject(id: string) {
  await (await database()).delete('projects', id)
}
