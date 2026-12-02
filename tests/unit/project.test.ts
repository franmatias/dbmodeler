
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { createProject, copyProject, exampleProject, newId, parseProject } from '../../src/domain/model/project'
import { advancedExample } from '../../src/domain/model/advancedExample'
import { deleteProject, readProject, readProjectState, writeCheckpoint, writeProject } from '../../src/services/storage'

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

  it('conserva etiquetas, posiciones de atributos, especializaciones y cardinalidades exactas', () => {
    const project = exampleProject()
    const { entities: [parent, child], relationships: [relation] } = project.models.er
    parent.specialization = { kind: 'overlapping', total: true, subtypes: [child.id] }
    relation.exactConstraints = true
    Object.assign(relation.ends[0], { min: 2, max: 5 })
    project.diagrams[0].notes = [{ id: newId(), x: 25, y: 30, text: 'Clientes y pedidos' }]
    project.diagrams[0].attributeOffsets = [{ elementId: parent.attributes[0].id, x: -40, y: 55 }]
    expect(parseProject(JSON.stringify(project))).toEqual(project)

    relation.ends[0].max = 1
    expect(() => parseProject(JSON.stringify(project))).toThrow('mínimo')
    relation.ends[0].max = 5
    child.specialization = { kind: 'disjoint', total: false, subtypes: [parent.id] }
    expect(() => parseProject(JSON.stringify(project))).toThrow('especialización')
  })

  it('guarda y elimina un documento en IndexedDB', async () => {
    const project = createProject('Inventario')
    const { id } = project.project
    await writeProject(project)
    expect(await readProject(id)).toEqual(project)
    await deleteProject(id)
    expect(await readProject(id)).toBeUndefined()
  })

  it('conserva el guardado manual cuando cambia el autoguardado', async () => {
    const saved = advancedExample()
    const { id } = saved.project
    await writeProject(saved)
    await writeCheckpoint(saved)
    const edited = structuredClone(saved)
    edited.diagrams[0].appearance = { background: '#ffefd0', stroke: '#123456', grid: 'lines', weight: 'bold', shape: 'rounded', connections: 'dashed' }
    await writeProject(edited)
    expect(await readProjectState(id)).toMatchObject({ document: edited, checkpoint: saved })
    expect(parseProject(JSON.stringify(edited))).toEqual(edited)
    await deleteProject(id)
    expect(await readProjectState(id)).toBeUndefined()
  })
})
