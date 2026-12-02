import * as v from 'valibot'

const id = v.pipe(v.string(), v.minLength(1), v.maxLength(120))
const name = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(120))
const expression = v.pipe(v.string(), v.maxLength(1000))
export const columnTypes = ['smallint', 'integer', 'bigint', 'decimal', 'real', 'char', 'varchar', 'text', 'boolean', 'date', 'time', 'datetime', 'binary'] as const
export const referenceActions = ['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL', 'SET DEFAULT'] as const
const integerTypes = new Set<string>(['smallint', 'integer', 'bigint'])
const type = v.object({
  kind: v.picklist(columnTypes),
  length: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(65535))),
  precision: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(65))),
  scale: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(30))),
})
const column = v.object({
  id, name, type, nullable: v.boolean(),
  default: v.optional(expression), autoIncrement: v.optional(v.boolean()), origin: v.optional(id),
})
const foreignKey = v.object({
  id, name: v.optional(name), columns: v.array(id), refTable: id, refColumns: v.array(id),
  onDelete: v.picklist(referenceActions), onUpdate: v.picklist(referenceActions), origin: v.optional(id),
})
const columnGroup = { name: v.optional(name), columns: v.array(id), origin: v.optional(id) }
const table = v.object({
  id, name, origin: v.optional(id), columns: v.pipe(v.array(column), v.maxLength(500)), primaryKey: v.array(id),
  foreignKeys: v.pipe(v.array(foreignKey), v.maxLength(500)),
  uniques: v.array(v.object(columnGroup)),
  checks: v.array(v.object({ name: v.optional(name), expression, origin: v.optional(id) })),
  indexes: v.array(v.object({ ...columnGroup, unique: v.optional(v.boolean()) })),
})
export const relationalSchema = v.object({ tables: v.pipe(v.array(table), v.maxLength(500)) })
export type RelationalModel = v.InferOutput<typeof relationalSchema>
export type Table = v.InferOutput<typeof table>
export type Column = v.InferOutput<typeof column>
export type ColumnType = v.InferOutput<typeof type>
export type ForeignKey = v.InferOutput<typeof foreignKey>

export function defaultType(kind: ColumnType['kind']): ColumnType {
  if (kind === 'varchar') return { kind, length: 255 }
  if (kind === 'char') return { kind, length: 1 }
  if (kind === 'decimal') return { kind, precision: 10, scale: 2 }
  return { kind }
}

export function columnTypeLabel(type: ColumnType): string {
  const { kind } = type
  const defaults = defaultType(kind)
  const labels = { integer: 'INTEGER', datetime: 'TIMESTAMP', binary: 'BINARY' } as const
  const label = kind in labels ? labels[kind as keyof typeof labels] : kind.toUpperCase()
  if (kind === 'char' || kind === 'varchar') return `${label}(${type.length ?? defaults.length})`
  if (kind === 'decimal') return `${label}(${type.precision ?? defaults.precision},${type.scale ?? defaults.scale})`
  return label
}

export function candidateKeys(table: Table) {
  return [table.primaryKey, ...table.uniques.map(({ columns }) => columns),
    ...table.indexes.filter(({ unique }) => unique).map(({ columns }) => columns)].filter((columns) => columns.length)
}

export function sameColumns(a: string[], b: string[]) {
  return a.length === b.length && a.every((value, index) => value === b[index])
}

const normalize = (value: string) => value.normalize('NFC').trim().toLowerCase()

export function validateForeignKey(model: RelationalModel, source: Table, key: ForeignKey) {
  const name = key.name && normalize(key.name)
  if (name && source.foreignKeys.some((item) => item.id !== key.id && item.name && normalize(item.name) === name)) {
    return 'Ya hay una clave foránea con ese nombre en esta tabla.'
  }
  const target = model.tables.find(({ id }) => id === key.refTable)
  const local = key.columns.map((id) => source.columns.find((column) => column.id === id))
  const referenced = key.refColumns.map((id) => target?.columns.find((column) => column.id === id))
  if (!target || !candidateKeys(target).some((columns) => sameColumns(columns, key.refColumns))) {
    return 'El destino debe ser una clave primaria o única.'
  }
  if (key.columns.length !== key.refColumns.length || !key.columns.length || new Set(key.columns).size !== key.columns.length
      || local.some((column) => !column) || referenced.some((column) => !column)) {
    return 'Asigna una columna de origen distinta a cada columna de la clave de destino.'
  }
  if (local.some((column, index) => columnTypeLabel(column!.type) !== columnTypeLabel(referenced[index]!.type))) {
    return 'Los tipos y parámetros de las columnas vinculadas deben coincidir.'
  }
  const actions = [key.onDelete, key.onUpdate]
  if (actions.includes('SET NULL') && local.some((column) => !column!.nullable)) {
    return 'SET NULL requiere que las columnas de origen admitan nulos.'
  }
  if (actions.includes('SET DEFAULT') && local.some((column) => !column!.nullable && !column!.default)) {
    return 'SET DEFAULT requiere un valor por defecto en cada columna de origen obligatoria.'
  }
}

export function validateRelational(model: RelationalModel) {
  const names = new Set<string>()
  for (const table of model.tables) {
    const tableName = normalize(table.name)
    if (!tableName || names.has(tableName)) return 'Las tablas deben tener nombres distintos y no vacíos.'
    names.add(tableName)
    const columns = new Map(table.columns.map((column) => [column.id, column]))
    const columnNames = table.columns.map((column) => normalize(column.name))
    if (columnNames.includes('') || new Set(columnNames).size !== columnNames.length) return `Los nombres de columna de «${table.name}» deben ser distintos y no vacíos.`
    const groups = [...(table.primaryKey.length ? [table.primaryKey] : []),
      ...table.uniques.map(({ columns }) => columns), ...table.indexes.map(({ columns }) => columns)]
    if (groups.some((group) => !group.length || new Set(group).size !== group.length || group.some((id) => !columns.has(id)))) {
      return `Hay una clave o índice con una columna inválida en «${table.name}».`
    }
    if (table.primaryKey.some((id) => columns.get(id)?.nullable)) return 'Las columnas de la clave primaria son obligatorias.'
    const auto = table.columns.filter((column) => column.autoIncrement)
    if (auto.length > 1 || auto.some(({ id, type }) => !integerTypes.has(type.kind) || table.primaryKey[0] !== id)) {
      return 'El autoincremento requiere una sola columna entera en la primera posición de la clave primaria.'
    }
    for (const { type } of table.columns) {
      if (type.kind === 'decimal' && (type.scale ?? 2) > (type.precision ?? 10)) return 'La escala decimal no puede superar la precisión.'
    }
    for (const key of table.foreignKeys) {
      const error = validateForeignKey(model, table, key)
      if (error) return `${table.name}: ${error}`
    }
  }
}

export function deleteColumns(model: RelationalModel, table: Table, removed: Set<string>) {
  const includesRemoved = (columns: string[]) => columns.some((id) => removed.has(id))
  table.columns = table.columns.filter(({ id }) => !removed.has(id))
  table.primaryKey = table.primaryKey.filter((id) => !removed.has(id))
  table.uniques = table.uniques.filter(({ columns }) => !includesRemoved(columns))
  table.indexes = table.indexes.filter(({ columns }) => !includesRemoved(columns))
  for (const source of model.tables) {
    source.foreignKeys = source.foreignKeys.filter((key) =>
      (source.id !== table.id || !includesRemoved(key.columns)) && (key.refTable !== table.id || !includesRemoved(key.refColumns)))
  }
}
