import { expect, it } from 'vitest'
import { createProject, parseProject } from '../../src/domain/model/project'
import { deleteColumns, validateRelational, type Column, type RelationalModel, type Table } from '../../src/domain/model/relational'

function table(id: string, columns: Column[]): Table {
  return { id, name: id, columns, primaryKey: columns.map(({ id }) => id), foreignKeys: [], uniques: [], checks: [], indexes: [] }
}

it('valida una clave compuesta y elimina sus referencias al borrar una columna', () => {
  const cliente = table('cliente', [
    { id: 'sucursal', name: 'sucursal', type: { kind: 'integer' }, nullable: false },
    { id: 'numero', name: 'numero', type: { kind: 'varchar', length: 10 }, nullable: false },
  ])
  const pedido = table('pedido', [
    { id: 'id_pedido', name: 'id_pedido', type: { kind: 'integer' }, nullable: false },
    { id: 'sucursal_cliente', name: 'sucursal_cliente', type: { kind: 'integer' }, nullable: true },
    { id: 'numero_cliente', name: 'numero_cliente', type: { kind: 'varchar', length: 10 }, nullable: true },
  ])
  pedido.primaryKey = ['id_pedido']
  pedido.foreignKeys.push({
    id: 'fk_cliente', columns: ['sucursal_cliente', 'numero_cliente'],
    refTable: 'cliente', refColumns: ['sucursal', 'numero'], onDelete: 'SET NULL', onUpdate: 'CASCADE',
  })
  const model: RelationalModel = { tables: [cliente, pedido] }
  const project = createProject('Base de pruebas')
  project.models.relational = model
  expect(parseProject(JSON.stringify(project)).models.relational).toEqual(model)
  pedido.columns[2].type.length = 5
  expect(validateRelational(model)).toContain('tipos y parámetros')
  pedido.columns[2].type.length = 10
  pedido.columns[2].nullable = false
  expect(validateRelational(model)).toContain('SET NULL')
  deleteColumns(model, cliente, new Set(['numero']))
  expect(pedido.foreignKeys).toEqual([])
  expect(cliente.primaryKey).toEqual(['sucursal'])
  expect(validateRelational(model)).toBeUndefined()
})
