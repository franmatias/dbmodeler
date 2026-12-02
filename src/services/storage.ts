
import { openDB, type DBSchema } from 'idb'
import type { ProjectFile } from '../domain/model/project'
import type { RelationalModel } from '../domain/model/relational'
import type { SqlDialect, SqlOutput } from '../domain/model/sql'

interface StorageSchema extends DBSchema {
  projects: {
    key: string
    value: { id: string; updatedAt: string; document: ProjectFile; checkpoint?: ProjectFile; relationalBackup?: RelationalModel }
    indexes: { 'by-date': string }
  }
  sqlOutputs: {
    key: [string, SqlDialect]
    value: SqlOutput
    indexes: { 'by-project': string }
  }
}

let opening: ReturnType<typeof connect> | undefined
function connect() {
  return openDB<StorageSchema>('dbmodeler', 2, {
    upgrade(db, previous) {
      if (previous < 1) db.createObjectStore('projects', { keyPath: 'id' }).createIndex('by-date', 'updatedAt')
      if (previous < 2) db.createObjectStore('sqlOutputs', { keyPath: ['projectId', 'dialect'] }).createIndex('by-project', 'projectId')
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
  await Promise.all([transaction.store.put({ ...previous, id, updatedAt, document }), transaction.done])
}

export async function writeCheckpoint(checkpoint: ProjectFile) {
  const id = checkpoint.project.id
  const transaction = (await database()).transaction('projects', 'readwrite')
  const previous = await transaction.store.get(id)
  const record = previous ?? { id, updatedAt: checkpoint.project.updatedAt, document: checkpoint }
  await Promise.all([transaction.store.put({ ...record, checkpoint }), transaction.done])
}

export async function writeRelationalBackup(id: string, model: RelationalModel) {
  const transaction = (await database()).transaction('projects', 'readwrite')
  const record = await transaction.store.get(id)
  if (!record) throw new Error('No se encontró el proyecto para guardar la copia anterior.')
  await Promise.all([transaction.store.put({ ...record, relationalBackup: model }), transaction.done])
}

export async function deleteProject(id: string) {
  const transaction = (await database()).transaction(['projects', 'sqlOutputs'], 'readwrite')
  const outputs = transaction.objectStore('sqlOutputs')
  const keys = await outputs.index('by-project').getAllKeys(id)
  await Promise.all([transaction.objectStore('projects').delete(id), ...keys.map((key) => outputs.delete(key)), transaction.done])
}

export async function readSqlOutput(projectId: string, dialect: SqlDialect) {
  return (await database()).get('sqlOutputs', [projectId, dialect])
}

export async function writeSqlOutput(output: SqlOutput) {
  const transaction = (await database()).transaction(['projects', 'sqlOutputs'], 'readwrite')
  const projects = transaction.objectStore('projects')
  const project = await projects.get(output.projectId)
  if (!project) throw new Error('No se encontró el proyecto.')
  project.document.settings.sqlDialect = output.dialect
  await Promise.all([projects.put(project), transaction.objectStore('sqlOutputs').put(output), transaction.done])
}
