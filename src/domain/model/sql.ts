import { defaultType, sameColumns, validateRelational, type ColumnType, type ForeignKey, type RelationalModel, type Table } from './relational'
import type { SqlDialect } from './sqlDialects'

export { dialectNames, type SqlDialect } from './sqlDialects'
export type SqlOutput = { projectId: string; dialect: SqlDialect; modelHash: string; sql: string; generatedAt: string; warnings?: string[] }

export async function sqlModelHash(model: RelationalModel) {
  const bytes = new TextEncoder().encode(JSON.stringify(model))
  const result = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(result), (value) => value.toString(16).padStart(2, '0')).join('')
}

function portable(type: ColumnType, dialect: SqlDialect) {
  const { kind } = type
  const defaults = defaultType(kind)
  const length = type.length ?? defaults.length
  const decimal = `${type.precision ?? defaults.precision}, ${type.scale ?? defaults.scale}`
  if (dialect === 'oracle') {
    const oracle = { smallint: 'NUMBER(5)', integer: 'NUMBER(10)', bigint: 'NUMBER(19)', real: 'BINARY_DOUBLE',
      text: 'CLOB', boolean: 'NUMBER(1)', date: 'DATE', datetime: 'TIMESTAMP', time: 'VARCHAR2(8 CHAR)', binary: 'BLOB',
      decimal: `NUMBER(${decimal})`, char: `CHAR(${length} CHAR)`, varchar: `VARCHAR2(${length} CHAR)` }
    return oracle[kind]
  }
  if (dialect === 'sqlserver') {
    const server = { smallint: 'SMALLINT', integer: 'INT', bigint: 'BIGINT', real: 'FLOAT(53)', text: 'NVARCHAR(MAX)',
      boolean: 'BIT', date: 'DATE', time: 'TIME', datetime: 'DATETIME2', binary: 'VARBINARY(MAX)',
      decimal: `DECIMAL(${decimal})`, char: `NCHAR(${length})`, varchar: `NVARCHAR(${length && length > 4000 ? 'MAX' : length})` }
    return server[kind]
  }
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
    else if (character === '[') quote = ']'
    else if (character === '(') depth++
    else if (character === ')') { if (--depth < 0) return false }
    else if (character === ';' || character === '#' || (!depth && character === ',')
      || text.startsWith('--', index) || text.startsWith('/*', index)) return false
  }
  return !!text && !quote && depth === 0
}

function cascadeConflict(model: RelationalModel, action: 'onDelete' | 'onUpdate') {
  const tables = new Map(model.tables.map((table) => [table.id, table.name]))
  const dependents = new Map(model.tables.map((table) => [table.id, [] as string[]]))
  for (const table of model.tables) for (const fk of table.foreignKeys) {
    if (['CASCADE', 'SET NULL', 'SET DEFAULT'].includes(fk[action])) dependents.get(fk.refTable)?.push(table.id)
  }
  for (const [root, branches] of dependents) {
    const visited = new Set([root])
    const pending = branches.slice()
    while (pending.length) {
      const related = pending.pop()!
      if (visited.has(related)) return `SQL Server: «${tables.get(root)}» origina un ciclo o varias rutas en cascada hacia «${tables.get(related)}» (${action === 'onDelete' ? 'ON DELETE' : 'ON UPDATE'}).`
      visited.add(related)
      pending.push(...dependents.get(related)!)
    }
  }
}

export function generateSql(model: RelationalModel, dialect: SqlDialect) {
  const errors = new Set<string>()
  const warnings = new Set<string>()
  const failure = validateRelational(model)
  if (failure) return { sql: '', errors: [failure], warnings: [] }
  if (!model.tables.length) return { sql: '', errors: ['Añade o convierte una tabla antes de generar SQL.'], warnings: [] }
  if (dialect === 'sqlserver') for (const action of ['onDelete', 'onUpdate'] as const) {
    const conflict = cascadeConflict(model, action)
    if (conflict) errors.add(conflict)
  }
  const delimiter = dialect === 'mysql' ? '`' : '"'
  const quoted = (name: string) => dialect === 'sqlserver' ? '[' + name.replaceAll(']', ']]') + ']'
    : delimiter + name.split(delimiter).join(delimiter + delimiter) + delimiter
  const utf8 = new TextEncoder()
  function identifier(name: string) {
    if (name.includes('\0') || (dialect === 'postgres' && utf8.encode(name).length > 63)
      || (dialect === 'oracle' && (utf8.encode(name).length > 128 || name.includes('"') || name === 'ROWID'))
      || (dialect === 'sqlserver' && name.length > 128)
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
  const constraintNames = new Set<string>()
  function named(name?: string, isForeign = false) {
    if (!name) return ''
    if (dialect === 'oracle' || dialect === 'sqlserver' || (dialect === 'mysql' && isForeign)) {
      const normalized = name.toLowerCase()
      if (constraintNames.has(normalized)) errors.add(`El nombre de restricción «${name}» se repite en el esquema.`)
      constraintNames.add(normalized)
    }
    return 'CONSTRAINT ' + identifier(name) + ' '
  }
  const deferred: string[] = []
  const created = new Set<string>()
  const statements: string[] = dialect === 'sqlite' ? ['PRAGMA foreign_keys = ON;'] : []
  const localIndexes = dialect === 'mysql' || dialect === 'sqlserver'
  const indexNames = new Set(dialect === 'sqlite' || dialect === 'postgres' ? model.tables.map((table) => table.name.toLowerCase()) : [])
  const inbound = new Map(model.tables.map((table) => [table.id, [] as ForeignKey[]]))
  for (const table of model.tables) for (const key of table.foreignKeys) inbound.get(key.refTable)?.push(key)
  function oracleUniqueIndexes(table: Table) {
    if (dialect !== 'oracle') return []
    const declared = [table.primaryKey, ...table.uniques.map((group) => group.columns)]
    return table.indexes.filter((index) => {
      if (!index.unique || declared.some((columns) => sameColumns(columns, index.columns))
        || !inbound.get(table.id)!.some((key) => sameColumns(key.refColumns, index.columns))) return false
      declared.push(index.columns)
      return true
    })
  }
  function reference(table: Table, key: ForeignKey, target: Table) {
    if (dialect === 'mysql' && (key.onDelete === 'SET DEFAULT' || key.onUpdate === 'SET DEFAULT')) {
      errors.add(`«${table.name}»: InnoDB no admite SET DEFAULT en claves foráneas.`)
    }
    const base = `${named(key.name, true)}FOREIGN KEY (${columns(table, key.columns)}) REFERENCES ${identifier(target.name)} (${columns(target, key.refColumns)})`
    if (dialect === 'oracle') {
      if (!['NO ACTION', 'RESTRICT'].includes(key.onUpdate)) errors.add(`«${table.name}»: Oracle no admite ON UPDATE ${key.onUpdate}.`)
      if (key.onDelete === 'SET DEFAULT') errors.add(`«${table.name}»: Oracle no admite ON DELETE SET DEFAULT.`)
      return key.onDelete === 'CASCADE' || key.onDelete === 'SET NULL' ? base + ' ON DELETE ' + key.onDelete : base
    }
    const action = (value: string) => dialect === 'sqlserver' && value === 'RESTRICT' ? 'NO ACTION' : value
    return `${base} ON DELETE ${action(key.onDelete)} ON UPDATE ${action(key.onUpdate)}`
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
    const promoted = oracleUniqueIndexes(table)
    const lines = table.columns.map((column) => {
      const label = `${table.name}.${column.name}`
      const length = column.type.length ?? defaultType(column.type.kind).length ?? 0
      if (dialect === 'oracle' || dialect === 'sqlserver') {
        const type = column.type.kind
        if (type === 'decimal' && (column.type.precision ?? 10) > 38) errors.add(`«${label}»: la precisión de ${dialect === 'oracle' ? 'Oracle' : 'SQL Server'} no puede superar 38.`)
        if (indexed.has(column.id) && (['text', 'binary'].includes(type) || (dialect === 'sqlserver' && type === 'varchar' && length > 4000))) {
          errors.add(`«${label}»: el tipo de datos largo no puede formar parte de una clave o índice de este esquema.`)
        }
        if (type === 'char' && length > (dialect === 'oracle' ? 2000 : 4000)) errors.add(`«${label}»: la longitud de carácter fijo supera el máximo del dialecto.`)
        if (dialect === 'oracle' && type === 'varchar' && length > 4000) errors.add(`«${label}»: la longitud supera el límite que usa Oracle con MAX_STRING_SIZE=STANDARD.`)
        if (dialect === 'oracle' && type === 'time') warnings.add(`«${label}»: Oracle representa la hora con VARCHAR2(8 CHAR), con el formato HH:MM:SS.`)
        if (dialect === 'sqlserver' && type === 'varchar' && length > 4000) warnings.add(`«${label}»: NVARCHAR(MAX) no impone la longitud original de ${length}.`)
      }
      if (dialect === 'mysql' && indexed.has(column.id) && ['text', 'binary'].includes(column.type.kind)) {
        errors.add(`«${label}»: el tipo TEXT o BLOB requiere un prefijo de índice en InnoDB.`)
      }
      if (dialect === 'mysql' && column.type.kind === 'char' && (column.type.length ?? 1) > 255) {
        errors.add(`«${label}»: MySQL / MariaDB admiten un máximo de 255 caracteres en CHAR.`)
      }
      let output = `${identifier(column.name)} ${portable(column.type, dialect)}`
      if (column.autoIncrement && dialect === 'sqlite') return output + ' PRIMARY KEY AUTOINCREMENT'
      const identityBeforeNull = dialect === 'oracle' || dialect === 'sqlserver'
      if (!identityBeforeNull && !column.nullable) output += ' NOT NULL'
      if (column.autoIncrement) output += dialect === 'mysql' ? ' AUTO_INCREMENT'
        : dialect === 'sqlserver' ? ' IDENTITY(1,1)' : ' GENERATED BY DEFAULT AS IDENTITY'
      if (column.default !== undefined) {
        if (!singleExpression(column.default)) errors.add(`«${label}»: introduce una sola expresión SQL válida para DEFAULT.`)
        let expression = column.default.trim()
        if (identityBeforeNull && column.type.kind === 'boolean') {
          const boolean = /^\(?\s*(TRUE|FALSE)\s*\)?$/i.exec(expression)
          if (boolean) expression = boolean[1].toUpperCase() === 'TRUE' ? '1' : '0'
        }
        if (dialect === 'sqlserver' && ['char', 'varchar', 'text'].includes(column.type.kind) && /^'(?:''|[^'])*'$/.test(expression)) expression = 'N' + expression
        output += ` DEFAULT (${expression})`
      }
      if (identityBeforeNull && !column.nullable) output += ' NOT NULL'
      if (dialect === 'oracle' && column.type.kind === 'boolean') output += ` CHECK (${identifier(column.name)} IN (0, 1))`
      return output
    })
    if (table.primaryKey.length && !(dialect === 'sqlite' && auto)) lines.push(`PRIMARY KEY (${columns(table, table.primaryKey)})`)
    for (const group of [...table.uniques, ...promoted]) lines.push(`${named(group.name)}UNIQUE (${columns(table, group.columns)})`)
    if (dialect === 'oracle') for (const group of [...table.uniques, ...promoted]) {
      if (!group.name) continue
      const name = group.name.toLowerCase()
      if (indexNames.has(name)) errors.add(`El nombre de índice «${group.name}» ya está en uso.`)
      indexNames.add(name)
    }
    if (promoted.length) warnings.add(`«${table.name}»: los índices únicos referenciados se emiten como restricciones UNIQUE en Oracle.`)
    for (const check of table.checks) {
      if (!singleExpression(check.expression)) errors.add(`«${table.name}»: introduce una sola expresión SQL válida para CHECK.`)
      lines.push(`${named(check.name)}CHECK (${check.expression.trim()})`)
    }
    for (const key of table.foreignKeys) {
      const target = lookup.get(key.refTable)!
      const constraint = reference(table, key, target)
      const inlineSelf = target === table && [target.primaryKey, ...target.uniques.map((group) => group.columns), ...promoted.map((group) => group.columns)]
        .some((keyColumns) => sameColumns(keyColumns, key.refColumns))
      if (dialect === 'sqlite' || inlineSelf || created.has(target.id)) lines.push(constraint)
      else deferred.push(`ALTER TABLE ${heading} ADD ${constraint};`)
    }
    statements.push(`CREATE TABLE ${heading} (\n  ${lines.join(',\n  ')}\n)${dialect === 'mysql' ? ' ENGINE=InnoDB' : ''};`)
    const inTable = new Set(table.indexes.flatMap((index) => index.name ? [index.name.toLowerCase()] : []))
    for (const [index, item] of table.indexes.entries()) {
      if (promoted.includes(item)) continue
      let name = item.name ?? `idx_${tableIndex + 1}_${index + 1}`
      let suffix = 2
      const occupied = (candidate: string) => (!localIndexes && indexNames.has(candidate.toLowerCase())) || inTable.has(candidate.toLowerCase())
      if (!item.name) while (occupied(name)) name = `idx_${tableIndex + 1}_${index + 1}_${suffix++}`
      if (!localIndexes && indexNames.has(name.toLowerCase())) errors.add(`El nombre de índice «${name}» ya está en uso.`)
      if (localIndexes && item.name && table.indexes.filter((other) => other.name?.toLowerCase() === name.toLowerCase()).length > 1) {
        errors.add(`El nombre de índice «${name}» se repite en «${table.name}».`)
      }
      indexNames.add(name.toLowerCase())
      inTable.add(name.toLowerCase())
      statements.push(`CREATE ${item.unique ? 'UNIQUE ' : ''}INDEX ${identifier(name)} ON ${heading} (${columns(table, item.columns)});`)
    }
    created.add(table.id)
  })

  return { sql: errors.size ? '' : [...statements, ...deferred].join('\n\n') + '\n', errors: [...errors], warnings: [...warnings] }
}
