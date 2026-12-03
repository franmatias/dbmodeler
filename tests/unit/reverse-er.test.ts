import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { exampleProject, parseProject } from '../../src/domain/model/project'
import { inferEr } from '../../src/domain/model/reverseEr'
import { inspectSql } from '../../src/domain/model/reverseSql'
import { makeReverseDiagram } from '../../src/features/reverse/reverseDiagram'
import { readProjectState, writeProject, writeReverseImport } from '../../src/services/storage'

it('organiza y guarda los modelos inferidos del SQL junto a la copia anterior', async () => {
  const project = exampleProject()
  const result = inspectSql(`
    CREATE TABLE autor (id INT PRIMARY KEY);
    CREATE TABLE libro (id INT PRIMARY KEY, autor_id INT NOT NULL REFERENCES autor(id));
  `)
  expect(result.errors).toEqual([])
  const { er, error } = inferEr(result.model)
  expect(error).toBeUndefined()
  if (!er) throw new Error('No se generó el modelo ER')
  expect(er.entities.map(({ name }) => name)).toEqual(['autor', 'libro'])
  expect(er.relationships[0].ends).toMatchObject([{ min: 1, max: 1 }, { min: 0, max: 'N' }])
  const diagram = await makeReverseDiagram(project, er)
  expect(diagram.nodes.map(({ elementId }) => elementId)).toEqual(
    [...er.entities, ...er.relationships].map(({ id }) => id),
  )

  await writeProject(project)
  const imported = { models: { relational: result.model, er }, diagrams: [diagram], relationalLayout: undefined }
  const { document } = await writeReverseImport(project, imported, true)
  expect(parseProject(JSON.stringify(document)).models).toEqual(imported.models)
  await expect(writeReverseImport(project, imported, true)).rejects.toThrow('El proyecto cambió')
  const stored = await readProjectState(project.project.id)
  expect(stored?.reverseBackup?.models).toEqual(project.models)
  expect(stored?.reverseBackup?.diagrams).toEqual(project.diagrams)
  expect(stored?.document.models).toEqual(imported.models)
})
