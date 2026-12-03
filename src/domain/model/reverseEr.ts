import { createAttribute, MAX_ER_ATTRIBUTES, MAX_ER_RELATIONSHIPS, newId, type Attribute, type Entity, type ProjectFile, type Relationship } from './project'
import { candidateKeys, type Column, type ColumnType, type ForeignKey, type RelationalModel, type Table } from './relational'

const types: Record<ColumnType['kind'], NonNullable<Attribute['dataType']>> = {
  smallint: 'integer', integer: 'integer', bigint: 'integer', decimal: 'decimal', real: 'decimal',
  char: 'text', varchar: 'text', text: 'text', time: 'text', binary: 'text',
  boolean: 'boolean', date: 'date', datetime: 'datetime',
}

function isUnique(table: Table, key: ForeignKey) {
  return candidateKeys(table).some((columns) => columns.every((id) => key.columns.includes(id)))
}

function makeAttribute(table: Table, column: Column): Attribute {
  return {
    ...createAttribute(column.name),
    dataType: types[column.type.kind],
    isKey: table.primaryKey.includes(column.id),
    isOptional: column.nullable,
    isUnique: candidateKeys(table).some((group) => group.length === 1 && group[0] === column.id && !table.primaryKey.includes(column.id)),
  }
}

function role(table: Table, key: ForeignKey) {
  const names = key.columns.map((id) => table.columns.find((column) => column.id === id)!.name)
  return names.join(', ').slice(0, 120)
}

export function inferEr(model: RelationalModel) {
  const referenced = new Set(model.tables.flatMap((table) => table.foreignKeys.map((key) => key.refTable)))
  const bridges = new Set(model.tables.filter((table) => {
    const [left, right] = table.foreignKeys
    if (referenced.has(table.id) || table.foreignKeys.length !== 2 || isUnique(table, left) || isUnique(table, right)) return false
    const columns = new Set([...left.columns, ...right.columns])
    return columns.size === left.columns.length + right.columns.length
      && columns.size === table.primaryKey.length && table.primaryKey.every((id) => columns.has(id))
  }).map(({ id }) => id))
  const relationshipCount = model.tables.reduce((total, table) =>
    total + (bridges.has(table.id) ? 1 : table.foreignKeys.length), 0)
  if (relationshipCount > MAX_ER_RELATIONSHIPS) {
    return { error: `El diagrama ER admite hasta ${MAX_ER_RELATIONSHIPS} relaciones. Se han detectado ${relationshipCount}.` }
  }
  for (const table of model.tables) {
    const count = table.columns.length - (bridges.has(table.id) ? table.primaryKey.length : 0)
    if (count > MAX_ER_ATTRIBUTES) return { error: `«${table.name}» supera los ${MAX_ER_ATTRIBUTES} atributos admitidos por elemento ER.` }
  }

  const entities = new Map<string, Entity>()
  for (const table of model.tables) if (!bridges.has(table.id)) {
    entities.set(table.id, { id: newId(), name: table.name, weak: false, attributes: table.columns.map((column) => makeAttribute(table, column)) })
  }
  const relationships: Relationship[] = []
  for (const table of model.tables) {
    const source = entities.get(table.id)
    if (!source) {
      const [left, right] = table.foreignKeys
      relationships.push({
        id: newId(), name: table.name,
        attributes: table.columns.filter(({ id }) => !table.primaryKey.includes(id)).map((column) => makeAttribute(table, column)),
        ends: [
          { entityId: entities.get(left.refTable)!.id, role: role(table, left), min: 0, max: 'N' },
          { entityId: entities.get(right.refTable)!.id, role: role(table, right), min: 0, max: 'N' },
        ],
      })
      continue
    }

    for (const key of table.foreignKeys) {
      const target = entities.get(key.refTable)!
      const optional = table.columns.some(({ id, nullable }) => nullable && key.columns.includes(id))
      const sourceRole = role(table, key)
      relationships.push({
        id: newId(), name: key.name ?? ('referencia por ' + sourceRole).slice(0, 120), attributes: [],
        ends: [
          { entityId: source.id, role: sourceRole, min: optional ? 0 : 1, max: 1 },
          { entityId: target.id, role: source === target ? 'referenciado' : undefined, min: 0, max: isUnique(table, key) ? 1 : 'N' },
        ],
      })
    }
  }

  const er: ProjectFile['models']['er'] = { entities: [...entities.values()], relationships }
  return { er, bridgeCount: bridges.size }
}
