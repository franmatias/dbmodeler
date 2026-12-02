
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { createProject, copyProject, exampleProject, parseProject } from '../../src/domain/model/project'
import { deleteProject, readProject, writeProject } from '../../src/services/storage'

describe('Proyecto ER', () => {
  it('conserva los identificadores, las cardinalidades y las posiciones entre exportación e importación', () => {
    const original = exampleProject()
    const parsed = parseProject(JSON.stringify(original))
    expect(parsed).toEqual(original)
    expect(parsed.models.er.relationships[0].ends.map(({ min, max }) => [min, max])).toEqual([[0, 'N'], [1, 1]])
    const copy = copyProject(parsed, 'Copia')
    expect(copy.project.id).not.toBe(parsed.project.id)
    expect(copy.models.er).toEqual(parsed.models.er)
  })

  it('rechaza archivos corruptos, versiones desconocidas y claves reservadas', () => {
    expect(() => parseProject('{')).toThrow('JSON válido')
    expect(() => parseProject('{"formatVersion":"2.0.0"}')).toThrow('versión')
    expect(() => parseProject('{"settings":{"__proto__":{}}}')).toThrow('clave JSON')
    expect(() => parseProject(' '.repeat(5 * 1024 * 1024 + 1))).toThrow('5 MB')
  })

  it('rechaza IDs duplicados y referencias a extremos inexistentes', () => {
    const project = exampleProject()
    const first = project.models.er.entities[0]
    project.models.er.entities.push({ ...first })
    expect(() => parseProject(JSON.stringify(project))).toThrow('repetido')
    project.models.er.entities.pop()
    project.models.er.relationships[0].ends[0].entityId = 'ausente'
    expect(() => parseProject(JSON.stringify(project))).toThrow('inexistente')
  })

  it('guarda y elimina un documento en IndexedDB', async () => {
    const project = createProject('Inventario')
    const { id } = project.project
    await writeProject(project)
    expect(await readProject(id)).toEqual(project)
    await deleteProject(id)
    expect(await readProject(id)).toBeUndefined()
  })
})
