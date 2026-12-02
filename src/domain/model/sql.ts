import { defaultType, sameColumns, validateRelational, type ColumnType, type ForeignKey, type RelationalModel, type Table } from './relational'

export const dialectNames = { mysql: 'MySQL / MariaDB', postgres: 'PostgreSQL', sqlite: 'SQLite' } as const
export type SqlDialect = keyof typeof dialectNames
export type SqlOutput = { projectId: string; dialect: SqlDialect; modelHash: string; sql: string; generatedAt: string }

export async function sqlModelHash(model: RelationalModel) {
  const bytes = new TextEncoder().encode(JSON.stringify(model))
  const result = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(result), (value) => value.toString(16).padStart(2, '0')).join('')
}

function portable(type: ColumnType, dialect: SqlDialect) {
  const { kind } = type
  const defaults = defaultType(kind)
  if (dialect === 'sqlite') {
    if (kind === 'binary') return 'BLOB'
    if (kind === 'decimal') return 'NUMERIC'
    if (kind === 'real') return 'REAL'
    if (['smallint', 'integer', 'bigint', 'boolean'].includes(kind)) return 'INTEGER'
    return 'TEXT'
  }
  if (kind === 'char' || kind === 'varchar') return `${kind.toUpperCase()}(${type.length ?? defaults.length})`
  if (kind === 'decimal') return `DECIMAL(${type.precision ?? defaults.precision}, ${type.scale ?? defaults.scale})`
  if (kind === 'binary') return dialect === 'postgres' ? 'BYTEA' : 'BLOB'
  if (kind === 'real') return dialect === 'postgres' ? 'DOUBLE PRECISION' : 'DOUBLE'
  if (kind === 'datetime') return dialect === 'postgres' ? 'TIMESTAMP' : 'DATETIME'
  return kind.toUpperCase()
}

function singleExpression(input: string) {
  const text = input.trim()
  let depth = 0
  let quote = ''
  for (let index = 0; index < text.length; index++) {
    const character = text[index]
    if (character === '\\' || character === '\0') return false
    if (quote) {
      if (character === quote) {
        if (text[index + 1] === quote) index++
        else quote = ''
      }
      continue
    }
    if (character === "'" || character === '"' || character === '`') quote = character
    else if (character === '(') depth++
    else if (character === ')') { if (--depth < 0) return false }
    else if (character === ';' || character === '#' || (!depth && character === ',')
      || text.startsWith('--', index) || text.startsWith('/*', index)) return false
  }
  return !!text && !quote && depth === 0
}

export function generateSql(model: RelationalModel, dialect: SqlDialect) {
  const errors = new Set<string>()
  const failure = validateRelational(model)
  if (failure) return { sql: '', errors: [failure] }
  if (!model.tables.length) return { sql: '', errors: ['Añade o convierte una tabla antes de generar SQL.'] }
  const delimiter = dialect === 'mysql' ? '`' : '"'
  const quoted = (name: string) => delimiter + name.split(delimiter).join(delimiter + delimiter) + delimiter
  const utf8 = new TextEncoder()
  function identifier(name: string) {
    if (name.includes('\0') || (dialect === 'postgres' && utf8.encode(name).length > 63)
      || (dialect === 'mysql' && Array.from(name).length > 64)) errors.add(`«${name}» supera las restricciones de identificadores del dialecto.`)
    return quoted(name)
  }
  const lookup = new Map(model.tables.map((table) => [table.id, table]))
  const visited = new Set<string>()
  const ordered: Table[] = []
  function visit(table: Table) {
    if (visited.has(table.id)) return
    visited.add(table.id)
    for (const key of table.foreignKeys) visit(lookup.get(key.refTable)!)
    ordered.push(table)
  }
  model.tables.forEach(visit)

  const nameOf = (table: Table, id: string) => identifier(table.columns.find((column) => column.id === id)!.name)
  const columns = (table: Table, ids: string[]) => ids.map((id) => nameOf(table, id)).join(', ')
  const named = (name?: string) => name ? 'CONSTRAINT ' + identifier(name) + ' ' : ''
  const deferred: string[] = []
  const created = new Set<string>()
  const statements: string[] = dialect === 'sqlite' ? ['PRAGMA foreign_keys = ON;'] : []
  const indexNames = new Set(model.tables.map((table) => table.name.toLowerCase()))
  const mysqlForeignNames = new Set<string>()
  function reference(table: Table, key: ForeignKey, target: Table) {
    if (dialect === 'mysql' && (key.onDelete === 'SET DEFAULT' || key.onUpdate === 'SET DEFAULT')) {
      errors.add(`«${table.name}»: InnoDB no admite SET DEFAULT en claves foráneas.`)
    }
    if (dialect === 'mysql' && key.name) {
      const name = key.name.toLowerCase()
      if (mysqlForeignNames.has(name)) errors.add(`El nombre de clave foránea «${key.name}» se repite en el esquema.`)
      mysqlForeignNames.add(name)
    }
    return `${named(key.name)}FOREIGN KEY (${columns(table, key.columns)}) REFERENCES ${identifier(target.name)} (${columns(target, key.refColumns)}) ON DELETE ${key.onDelete} ON UPDATE ${key.onUpdate}`
  }

  ordered.forEach((table, tableIndex) => {
    const heading = identifier(table.name)
    if (!table.columns.length) errors.add(`La tabla «${table.name}» no tiene columnas.`)
    const auto = table.columns.find(({ autoIncrement }) => autoIncrement)
    if (auto?.default) errors.add(`«${table.name}.${auto.name}» no puede declarar un valor por defecto y autoincremento.`)
    if (auto && dialect === 'sqlite' && table.primaryKey.length !== 1) {
      errors.add(`«${table.name}»: SQLite requiere una clave primaria de una sola columna para AUTOINCREMENT.`)
    }
    const indexed = new Set([...table.primaryKey, ...table.uniques.flatMap((group) => group.columns),
      ...table.indexes.flatMap((group) => group.columns), ...table.foreignKeys.flatMap((key) => key.columns)])
    const lines = table.columns.map((column) => {
      const label = `${table.name}.${column.name}`
      if (dialect === 'mysql' && indexed.has(column.id) && ['text', 'binary'].includes(column.type.kind)) {
        errors.add(`«${label}»: el tipo TEXT o BLOB requiere un prefijo de índice en InnoDB.`)
      }
      if (dialect === 'mysql' && column.type.kind === 'char' && (column.type.length ?? 1) > 255) {
        errors.add(`«${label}»: MySQL / MariaDB admiten un máximo de 255 caracteres en CHAR.`)
      }
      let output = `${identifier(column.name)} ${portable(column.type, dialect)}`
      if (column.autoIncrement && dialect === 'sqlite') return output + ' PRIMARY KEY AUTOINCREMENT'
      if (!column.nullable) output += ' NOT NULL'
      if (column.autoIncrement) output += dialect === 'mysql' ? ' AUTO_INCREMENT' : ' GENERATED BY DEFAULT AS IDENTITY'
      if (column.default !== undefined) {
        if (!singleExpression(column.default)) errors.add(`«${label}»: introduce una sola expresión SQL válida para DEFAULT.`)
        output += ` DEFAULT (${column.default.trim()})`
      }
      return output
    })
    if (table.primaryKey.length && !(dialect === 'sqlite' && auto)) lines.push(`PRIMARY KEY (${columns(table, table.primaryKey)})`)
    for (const group of table.uniques) lines.push(`${named(group.name)}UNIQUE (${columns(table, group.columns)})`)
    for (const check of table.checks) {
      if (!singleExpression(check.expression)) errors.add(`«${table.name}»: introduce una sola expresión SQL válida para CHECK.`)
      lines.push(`${named(check.name)}CHECK (${check.expression.trim()})`)
    }
    for (const key of table.foreignKeys) {
      const target = lookup.get(key.refTable)!
      const constraint = reference(table, key, target)
      const inlineSelf = target === table && [target.primaryKey, ...target.uniques.map((group) => group.columns)]
        .some((keyColumns) => sameColumns(keyColumns, key.refColumns))
      if (dialect === 'sqlite' || inlineSelf || created.has(target.id)) lines.push(constraint)
      else deferred.push(`ALTER TABLE ${heading} ADD ${constraint};`)
    }
    statements.push(`CREATE TABLE ${heading} (\n  ${lines.join(',\n  ')}\n)${dialect === 'mysql' ? ' ENGINE=InnoDB' : ''};`)
    const inTable = new Set(table.indexes.flatMap((index) => index.name ? [index.name.toLowerCase()] : []))
    for (const [index, item] of table.indexes.entries()) {
      let name = item.name ?? `idx_${tableIndex + 1}_${index + 1}`
      let suffix = 2
      const occupied = (candidate: string) => (dialect !== 'mysql' && indexNames.has(candidate.toLowerCase())) || inTable.has(candidate.toLowerCase())
      if (!item.name) while (occupied(name)) name = `idx_${tableIndex + 1}_${index + 1}_${suffix++}`
      if (dialect !== 'mysql' && indexNames.has(name.toLowerCase())) errors.add(`El nombre de índice «${name}» ya está en uso.`)
      if (dialect === 'mysql' && item.name && table.indexes.filter((other) => other.name?.toLowerCase() === name.toLowerCase()).length > 1) {
        errors.add(`El nombre de índice «${name}» se repite en «${table.name}».`)
      }
      indexNames.add(name.toLowerCase())
      inTable.add(name.toLowerCase())
      statements.push(`CREATE ${item.unique ? 'UNIQUE ' : ''}INDEX ${identifier(name)} ON ${heading} (${columns(table, item.columns)});`)
    }
    created.add(table.id)
  })

  return { sql: errors.size ? '' : [...statements, ...deferred].join('\n\n') + '\n', errors: [...errors] }
}
