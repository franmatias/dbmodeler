import * as v from 'valibot'
import { newId } from './project'
import { defaultType, referenceActions, relationalSchema, validateRelational, type ColumnType, type ForeignKey, type RelationalModel, type Table } from './relational'

export const MAX_SQL_BYTES = 1024 * 1024
type Token = { raw: string; at: number; line: number }
type PendingGroup = { name?: string; columns: string[]; unique?: boolean }
type PendingReference = { name?: string; columns: string[]; target: string; referenced: string[]; onDelete: ForeignKey['onDelete']; onUpdate: ForeignKey['onUpdate'] }
type Draft = { table: Table; primary: string[]; uniques: PendingGroup[]; indexes: PendingGroup[]; foreign: PendingReference[] }
const key = (name: string) => name.normalize('NFC').toLowerCase()

function statements(sql: string) {
  const token = /\s+|--[^\r\n]*|#[^\r\n]*|\/\*[\s\S]*?\*\/|'(?:''|\\[\s\S]|[^'\\])*'|"(?:""|\\[\s\S]|[^"\\])*"|`(?:``|[^`])*`|[\p{L}_][\p{L}\p{N}_]*|\d+(?:\.\d+)?|./ysu
  const directive = /DELIMITER[\t ]+(\S+)[\t ]*(?:\r?\n|$)/iy
  const result: Token[][] = []
  let current: Token[] = []
  let delimiter = ';'
  let at = 0
  let line = 1
  while (at < sql.length) {
    directive.lastIndex = at
    const change = current.length ? null : directive.exec(sql)
    if (change) {
      delimiter = change[1]
      line += Number(change[0].endsWith('\n'))
      at = directive.lastIndex
    } else if (sql.startsWith(delimiter, at)) {
      if (current.length) result.push(current)
      current = []
      at += delimiter.length
    } else {
      token.lastIndex = at
      const raw = token.exec(sql)?.[0]
      if (!raw || ["'", '"', '`'].includes(raw) || (raw === '/' && sql[at + 1] === '*')) {
        throw new Error(`Línea ${line}. Hay un texto, identificador o comentario sin cerrar.`)
      }
      if (!/^\s|^--|^#|^\/\*/.test(raw)) current.push({ raw, at, line })
      line += raw.match(/\n/g)?.length ?? 0
      at = token.lastIndex
    }
  }
  if (current.length) result.push(current)
  return result
}

class Cursor {
  index = 0
  constructor(readonly tokens: Token[]) {}
  get raw() { return this.tokens[this.index]?.raw ?? '' }
  get upper() { return this.raw.toUpperCase() }
  take(value: string) {
    if (this.upper !== value) return false
    this.index++
    return true
  }
  require(value: string) { if (!this.take(value)) throw new Error(`Se esperaba ${value}.`) }
  name() {
    const token = this.raw
    if (!token || !/^[\p{L}\p{N}_`"]/u.test(token)) throw new Error('Se esperaba un identificador.')
    this.index++
    if (token.startsWith('`') || token.startsWith('"')) return token.slice(1, -1).split(token[0] + token[0]).join(token[0])
    return token
  }
  qualified() {
    const first = this.name()
    return this.take('.') ? first + '.' + this.name() : first
  }
  list() {
    this.require('(')
    const items: Token[][] = []
    let depth = 1
    let start = this.index
    while (this.raw) {
      const value = this.raw
      if (value === '(') depth++
      if (value === ')') depth--
      if (!depth || (value === ',' && depth === 1)) {
        if (start === this.index) throw new Error('La lista contiene un elemento vacío.')
        items.push(this.tokens.slice(start, this.index))
        start = this.index + 1
      }
      this.index++
      if (!depth) return items
    }
    throw new Error('Falta el cierre de un paréntesis.')
  }
}

const aliases: Record<string, ColumnType['kind']> = {
  tinyint: 'smallint', smallint: 'smallint', mediumint: 'integer', int: 'integer', integer: 'integer', bigint: 'bigint',
  numeric: 'decimal', decimal: 'decimal', real: 'real', double: 'real', float: 'real', char: 'char', character: 'char',
  varchar: 'varchar', text: 'text', tinytext: 'text', mediumtext: 'text', longtext: 'text', boolean: 'boolean', bool: 'boolean',
  date: 'date', time: 'time', datetime: 'datetime', timestamp: 'datetime', blob: 'binary', bytea: 'binary', binary: 'binary',
  varbinary: 'binary', tinyblob: 'binary', mediumblob: 'binary', longblob: 'binary', serial: 'integer', bigserial: 'bigint', smallserial: 'smallint',
}
const stops = new Set(['NOT', 'NULL', 'PRIMARY', 'UNIQUE', 'DEFAULT', 'AUTO_INCREMENT', 'AUTOINCREMENT', 'CHECK',
  'REFERENCES', 'COMMENT', 'COLLATE', 'CONSTRAINT', 'GENERATED', 'ON', 'UNSIGNED', 'CHARACTER'])

export function inspectSql(sql: string) {
  const model: RelationalModel = { tables: [] }
  const errors: string[] = []
  const warnings: string[] = []
  const drafts = new Map<string, Draft>()
  const extra: { tokens: Token[]; index: boolean; unique?: boolean }[] = []
  const warn = (line: number, message: string) => { if (warnings.length < 150) warnings.push(`Línea ${line}. ${message}`) }
  const source = (tokens: Token[]) => !tokens.length ? '' : sql.slice(tokens[0].at, tokens.at(-1)!.at + tokens.at(-1)!.raw.length)

  function columns(cursor: Cursor, line: number) {
    return cursor.list().map((part) => {
      const field = new Cursor(part)
      const name = field.name()
      if (field.raw) warn(line, `Se omitió el prefijo, orden u opción de la columna «${name}» en el índice.`)
      return name
    })
  }
  function reference(cursor: Cursor, names: string[], line: number, name?: string): PendingReference {
    cursor.require('REFERENCES')
    const target = cursor.qualified()
    const referenced = cursor.raw === '(' ? columns(cursor, line) : []
    const pending: PendingReference = { name, columns: names, target, referenced, onDelete: 'NO ACTION', onUpdate: 'NO ACTION' }
    while (cursor.take('ON')) {
      const actionType = cursor.upper
      if (actionType !== 'DELETE' && actionType !== 'UPDATE') throw new Error('Se esperaba ON DELETE u ON UPDATE.')
      cursor.index++
      let action = cursor.upper
      cursor.index++
      if (action === 'NO' || action === 'SET') { action += ' ' + cursor.upper; cursor.index++ }
      if (!referenceActions.includes(action as ForeignKey['onDelete'])) throw new Error(`Acción referencial desconocida «${action}».`)
      pending[actionType === 'DELETE' ? 'onDelete' : 'onUpdate'] = action as ForeignKey['onDelete']
    }
    return pending
  }
  function definition(cursor: Cursor, draft: Draft, line: number) {
    const name = cursor.take('CONSTRAINT') && !['PRIMARY', 'FOREIGN', 'UNIQUE', 'CHECK'].includes(cursor.upper) ? cursor.name() : undefined
    if (cursor.take('PRIMARY')) {
      cursor.require('KEY')
      if (draft.primary.length) throw new Error('La tabla declara más de una clave primaria.')
      draft.primary = columns(cursor, line)
      return true
    }
    if (cursor.take('FOREIGN')) {
      cursor.require('KEY')
      const indexName = cursor.raw === '(' ? undefined : cursor.name()
      draft.foreign.push(reference(cursor, columns(cursor, line), line, name ?? indexName))
      return true
    }
    const unique = cursor.take('UNIQUE')
    if (unique || cursor.upper === 'INDEX' || cursor.upper === 'KEY') {
      if (cursor.upper === 'INDEX' || cursor.upper === 'KEY') cursor.index++
      const indexName = cursor.raw === '(' ? undefined : cursor.name()
      const definition = { name: name ?? indexName, columns: columns(cursor, line) }
      if (unique) draft.uniques.push(definition)
      else draft.indexes.push(definition)
      return true
    }
    if (cursor.take('CHECK')) {
      draft.table.checks.push({ name, expression: cursor.list().map(source).join(', ') })
      return true
    }
    return false
  }
  function column(cursor: Cursor, draft: Draft, line: number) {
    const name = cursor.name()
    const native = key(cursor.name())
    let type = Object.hasOwn(aliases, native) ? aliases[native] : undefined
    if (native === 'double') cursor.take('PRECISION')
    if (native === 'character' && cursor.take('VARYING')) type = 'varchar'
    if (!type) { type = 'varchar'; warn(line, `«${name}»: el tipo ${native} se ha convertido a VARCHAR(255).`) }
    const args = cursor.raw === '(' ? cursor.list().map((part) => Number(source(part))) : []
    const physical = defaultType(type)
    if (args.length && (type === 'varchar' || type === 'char') && Number.isInteger(args[0])) physical.length = args[0]
    if (type === 'decimal' && args.length) {
      physical.precision = args[0]
      physical.scale = args[1] ?? 0
    }
    let nullable = true
    let autoIncrement = native.endsWith('serial')
    let defaultValue: string | undefined
    const skipped = new Set<string>()
    while (cursor.raw) {
      const option = cursor.upper
      if (cursor.take('NOT')) { cursor.require('NULL'); nullable = false }
      else if (cursor.take('NULL')) nullable = true
      else if (cursor.take('PRIMARY')) {
        cursor.require('KEY')
        if (draft.primary.length) throw new Error('La tabla declara más de una clave primaria.')
        draft.primary = [name]
      } else if (cursor.take('UNIQUE')) { cursor.take('KEY'); draft.uniques.push({ columns: [name] }) }
      else if (cursor.take('AUTO_INCREMENT') || cursor.take('AUTOINCREMENT')) autoIncrement = true
      else if (cursor.take('GENERATED')) {
        if (!cursor.take('ALWAYS')) { cursor.require('BY'); cursor.require('DEFAULT') }
        cursor.require('AS')
        if (cursor.take('IDENTITY')) { autoIncrement = true; if (cursor.raw === '(') cursor.list() }
        else { if (cursor.raw === '(') cursor.list(); warn(line, `Se omitió la expresión generada de «${name}».`) }
      } else if (cursor.take('DEFAULT')) {
        const start = cursor.index
        if (!cursor.raw) throw new Error('Falta la expresión de DEFAULT.')
        if (cursor.raw === '(') cursor.list()
        else {
          while (cursor.raw && (cursor.index === start || !stops.has(cursor.upper))) {
            if (cursor.raw === '(') cursor.list()
            else cursor.index++
          }
        }
        defaultValue = source(cursor.tokens.slice(start, cursor.index))
      } else if (cursor.take('CHECK')) draft.table.checks.push({ expression: cursor.list().map(source).join(', ') })
      else if (option === 'REFERENCES') draft.foreign.push(reference(cursor, [name], line))
      else {
        skipped.add(cursor.raw)
        if (cursor.raw === '(') cursor.list()
        else cursor.index++
      }
    }
    if (skipped.size) warn(line, `Se omitieron opciones de «${name}»: ${[...skipped].join(' ')}.`)
    draft.table.columns.push({ id: newId(), name, type: physical, nullable,
      default: defaultValue, autoIncrement: autoIncrement || undefined })
  }

  const findTable = (name: string, context?: string) => {
    const schema = context?.includes('.') ? context.slice(0, context.lastIndexOf('.')) : undefined
    return (!name.includes('.') && schema ? drafts.get(key(schema + '.' + name)) : undefined) ?? drafts.get(key(name))
  }
  try {
    if (new TextEncoder().encode(sql).length > MAX_SQL_BYTES) throw new Error('El script supera el límite de 1 MiB.')
    if (sql.includes('\0')) throw new Error('El script contiene caracteres nulos.')
    for (const tokens of statements(sql)) {
      const line = tokens[0].line
      const cursor = new Cursor(tokens)
      try {
        if (cursor.take('CREATE')) {
          if (cursor.take('TABLE')) {
            if (cursor.take('IF')) { cursor.require('NOT'); cursor.require('EXISTS') }
            const name = cursor.qualified()
            if (drafts.has(key(name))) throw new Error(`La tabla «${name}» está repetida.`)
            const draft: Draft = { table: { id: newId(), name, columns: [], primaryKey: [], foreignKeys: [], uniques: [], indexes: [], checks: [] },
              primary: [], uniques: [], indexes: [], foreign: [] }
            if (name.includes('.')) warn(line, `«${name}» se conserva como nombre completo en el modelo.`)
            for (const item of cursor.list()) {
              const definitionCursor = new Cursor(item)
              if (!definition(definitionCursor, draft, item[0].line)) {
                if (['FULLTEXT', 'SPATIAL'].includes(definitionCursor.upper)) warn(item[0].line, `Se omitió un índice ${definitionCursor.upper}.`)
                else column(definitionCursor, draft, item[0].line)
              }
            }
            drafts.set(key(name), draft)
          } else {
            const unique = cursor.take('UNIQUE')
            if (cursor.take('INDEX')) extra.push({ tokens: tokens.slice(cursor.index), index: true, unique })
            else warn(line, `Sentencia CREATE ${cursor.upper || '(incompleta)'} omitida.`)
          }
        } else if (cursor.take('ALTER') && cursor.take('TABLE')) extra.push({ tokens: tokens.slice(cursor.index), index: false })
        else warn(line, `Sentencia ${tokens[0].raw.toUpperCase()} omitida.`)
      } catch (reason) { errors.push(`Línea ${line}. ${(reason as Error).message}`) }
    }
    for (const item of extra) {
      const cursor = new Cursor(item.tokens)
      const line = item.tokens[0]?.line ?? 1
      try {
        if (item.index) {
          if (cursor.take('IF')) { cursor.require('NOT'); cursor.require('EXISTS') }
          const name = cursor.name()
          cursor.require('ON')
          const table = cursor.qualified()
          const draft = findTable(table)
          if (!draft) throw new Error(`El índice «${name}» corresponde a una tabla no declarada: «${table}».`)
          draft.indexes.push({ name, columns: columns(cursor, line), unique: item.unique })
        } else {
          const name = cursor.qualified()
          const draft = findTable(name)
          if (!draft) throw new Error(`ALTER TABLE hace referencia a una tabla no declarada: «${name}».`)
          do {
            if (!cursor.take('ADD') || !definition(cursor, draft, line)) {
              warn(line, 'Se omitió una acción ALTER TABLE distinta de añadir claves, índices o CHECK.')
              break
            }
          } while (cursor.take(','))
        }
      } catch (reason) { errors.push(`Línea ${line}. ${(reason as Error).message}`) }
    }

    function ids(draft: Draft, fields: string[]) {
      return fields.map((name) => {
        const column = draft.table.columns.find((item) => key(item.name) === key(name))
        if (!column) throw new Error(`«${draft.table.name}» no contiene la columna «${name}».`)
        return column.id
      })
    }
    for (const draft of drafts.values()) {
      const table = draft.table
      table.primaryKey = ids(draft, draft.primary)
      for (const column of table.columns) if (table.primaryKey.includes(column.id)) column.nullable = false
      table.uniques = draft.uniques.map((item) => ({ ...item, columns: ids(draft, item.columns) }))
      table.indexes = draft.indexes.map((item) => ({ ...item, columns: ids(draft, item.columns) }))
      model.tables.push(table)
    }
    for (const draft of drafts.values()) for (const reference of draft.foreign) {
      const target = findTable(reference.target, draft.table.name)
      if (!target) throw new Error(`La clave foránea de «${draft.table.name}» referencia una tabla no declarada: «${reference.target}».`)
      const { name, columns, referenced, onDelete, onUpdate } = reference
      draft.table.foreignKeys.push({ id: newId(), name, columns: ids(draft, columns), refTable: target.table.id,
        refColumns: referenced.length ? ids(target, referenced) : target.table.primaryKey.slice(), onDelete, onUpdate })
    }
    if (!model.tables.length) errors.push('El script no contiene ninguna definición CREATE TABLE compatible.')
    if (model.tables.some((table) => !table.columns.length)) errors.push('Todas las tablas deben contener al menos una columna.')
    const checked = v.safeParse(relationalSchema, model)
    if (!checked.success) errors.push('Hay un tipo, parámetro o tamaño que queda fuera de los límites del modelo relacional.')
    else {
      const problem = validateRelational(checked.output)
      if (problem) errors.push(problem)
    }
  } catch (reason) { errors.push((reason as Error).message) }
  return { model, errors, warnings }
}
