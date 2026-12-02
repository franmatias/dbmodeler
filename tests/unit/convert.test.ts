import { expect, it } from 'vitest'
import { advancedExample } from '../../src/domain/model/advancedExample'
import { convertEr } from '../../src/domain/model/convert'
import { createAttribute, exampleProject, parseProject } from '../../src/domain/model/project'

it('genera la FK obligatoria de Pedido y una salida determinista', () => {
  const project = exampleProject()
  const { model, errors } = convertEr(project)
  expect(errors).toEqual([])
  const client = model.tables.find(({ name }) => name === 'cliente')!
  const order = model.tables.find(({ name }) => name === 'pedido')!
  const fk = order.foreignKeys[0]
  expect(fk).toMatchObject({ refTable: client.id, refColumns: client.primaryKey, origin: project.models.er.relationships[0].id })
  expect(order.columns.find(({ id }) => id === fk.columns[0])).toMatchObject({ name: 'cliente_id', nullable: false })
  project.models.relational = model
  expect(convertEr(project).model).toEqual(model)
  expect(parseProject(JSON.stringify(project)).models.relational).toEqual(model)
})

it('convierte jerarquías, entidades débiles, relaciones N:M y atributos multivaluados', () => {
  const project = advancedExample()
  const converted = convertEr(project)
  expect(converted.errors).toEqual([])
  const table = (name: string) => converted.model.tables.find((table) => table.name === name)!
  expect(table('edicion_anual').primaryKey).toHaveLength(3)
  expect(table('edicion_anual').foreignKeys[0].onDelete).toBe('CASCADE')
  expect(table('docente').foreignKeys[0].refTable).toBe(table('personal').id)
  expect(table('inscripcion').foreignKeys).toHaveLength(2)
  expect(table('inscripcion').primaryKey).toHaveLength(4)
  expect(table('prerrequisito').foreignKeys.map((key) => key.refTable)).toEqual([table('modulo').id, table('modulo').id])
  expect(table('persona_telefono').primaryKey).toHaveLength(2)
  expect(table('persona').columns.map(({ name }) => name)).toContain('direccion_calle')
  expect(table('persona').columns.map(({ name }) => name)).not.toContain('edad')
  expect(converted.explanations.some((text) => text.includes('límites exactos'))).toBe(true)
})

it('señala cardinalidades incompletas e identificadores inválidos', () => {
  const project = exampleProject()
  const { entities, relationships } = project.models.er
  relationships[0].ends[1].max = null
  entities[0].attributes.push({ ...createAttribute('edades'), isKey: true, isMultivalued: true })
  const { errors } = convertEr(project)
  expect(errors).toEqual(expect.arrayContaining([
    expect.objectContaining({ code: 'ER003', elementId: entities[0].id }),
    expect.objectContaining({ code: 'ER005', elementId: relationships[0].id }),
  ]))
})

it('elige la participación obligatoria en 1:1 y conserva el identificador con claves sustitutas', () => {
  const project = exampleProject()
  const [relation] = project.models.er.relationships
  relation.ends[0].max = 1
  const { model, errors } = convertEr(project, { ...project.settings, keyStrategy: 'surrogate', naming: 'camelCase' })
  expect(errors).toEqual([])
  const order = model.tables.find(({ name }) => name === 'pedido')!
  expect(order.columns.find(({ id }) => id === order.primaryKey[0])).toMatchObject({ name: 'id', autoIncrement: true })
  expect(order.columns.find(({ name }) => name === 'clienteId')?.nullable).toBe(false)
  expect(order.uniques).toEqual(expect.arrayContaining([
    expect.objectContaining({ columns: order.foreignKeys[0].columns, origin: relation.id }),
    expect.objectContaining({ columns: [order.columns.find(({ name }) => name === 'idPedido')!.id] }),
  ]))
})
