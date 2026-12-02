import type { Attribute, Entity, ProjectFile, Relationship } from './project'
import { defaultType, sameColumns, validateRelational, type Column, type ColumnType, type RelationalModel, type Table } from './relational'

export type ConversionOptions = Pick<ProjectFile['settings'], 'naming' | 'pluralTables' | 'fkSuffix' | 'keyStrategy'>
export type ConversionIssue = { code: string; text: string; elementId?: string }
type DeferredAttribute = { table: Table; attribute: Attribute; path: string[] }

const portableTypes: Record<NonNullable<Attribute['dataType']>, ColumnType['kind']> = {
  text: 'varchar', integer: 'integer', decimal: 'decimal', date: 'date', datetime: 'datetime', boolean: 'boolean',
}
const normalized = (name: string) => name.normalize('NFC').trim().toLowerCase()

function stableId(parts: string[]) {
  let value = 14695981039346656037n
  for (const char of JSON.stringify(parts)) {
    value = BigInt.asUintN(64, (value ^ BigInt(char.codePointAt(0)!)) * 1099511628211n)
  }
  return 'dbm_rel_' + value.toString(16).padStart(16, '0')
}

function distinct(name: string, existing: { name: string }[]) {
  const taken = new Set(existing.map((item) => normalized(item.name)))
  let candidate = name.slice(0, 110)
  let number = 2
  while (taken.has(normalized(candidate))) candidate = `${name.slice(0, 110)}_${number++}`
  return candidate
}

export function convertEr(project: ProjectFile, options: ConversionOptions = project.settings) {
  const { entities, relationships } = project.models.er
  const model: RelationalModel = { tables: [] }
  const errors: ConversionIssue[] = []
  const explanations: string[] = []
  const tables = new Map<string, Table>()
  const entityById = new Map(entities.map((entity) => [entity.id, entity]))
  const relationsById = new Map(relationships.map((relation) => [relation.id, relation]))
  const inheritance = new Map<string, Entity[]>()
  const identifying = new Map<string, { owner: Entity; relation: Relationship }>()
  const usedIds = new Set([project.project.id, ...project.diagrams.flatMap((diagram) =>
    [diagram.id, ...(diagram.notes ?? []).map(({ id }) => id)])])
  const pending: DeferredAttribute[] = []
  const processing = new Set<string>()
  const issue = (code: string, text: string, elementId?: string) => errors.push({ code, text, elementId })

  function identifier(...parts: string[]) {
    const seed = stableId(parts)
    let id = seed
    let index = 2
    while (usedIds.has(id)) id = `${seed}_${index++}`
    usedIds.add(id)
    return id
  }

  function physicalName(...parts: string[]) {
    const words = parts.join(' ').replace(/([a-z\d])([A-Z])/g, '$1 $2').normalize('NFD')
      .replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]+/g) ?? ['elemento']
    if (/^\d/.test(words[0])) words.unshift('n')
    if (options.naming === 'snake_case') return words.join('_')
    return words.map((word, index) => !index && options.naming === 'camelCase' ? word : word[0].toUpperCase() + word.slice(1)).join('')
  }

  function newTable(origin: string, path: string[], kind: string): Table {
    const parts = [...path]
    if (options.pluralTables) {
      const last = parts.at(-1)!
      const end = last.toLowerCase().at(-1)
      if (end !== 's') parts[parts.length - 1] = last + (/[aeiouáéíóú]/iu.test(end ?? '') ? 's' : 'es')
    }
    const table: Table = { id: identifier('table', kind, origin), origin,
      name: distinct(physicalName(...parts), model.tables), columns: [], primaryKey: [], foreignKeys: [], uniques: [], checks: [], indexes: [] }
    model.tables.push(table)
    return table
  }

  function column(table: Table, origin: string, type: ColumnType, path: string[], nullable: boolean, ...identity: string[]): Column {
    const column: Column = { id: identifier('column', table.id, origin, ...identity), origin,
      name: distinct(physicalName(...path), table.columns), type, nullable }
    table.columns.push(column)
    return column
  }

  function unique(table: Table, columns: string[], origin: string) {
    if (columns.length && !table.uniques.some((group) => sameColumns(group.columns, columns))) table.uniques.push({ columns, origin })
  }

  function foreign(table: Table, target: Table, origin: string, prefix: string, isRequired: boolean, tag: string, identifying = false) {
    if (!target.primaryKey.length) return []
    const columns = target.primaryKey.map((id) => {
      const key = target.columns.find((item) => item.id === id)!
      const parts = target.primaryKey.length === 1 && !identifying ? [prefix, options.fkSuffix] : [prefix, key.name]
      return column(table, origin, { ...key.type }, parts, !isRequired, tag, id).id
    })
    table.foreignKeys.push({ id: identifier('fk', table.id, origin, tag), origin, columns, refTable: target.id,
      refColumns: [...target.primaryKey], onDelete: identifying ? 'CASCADE' : 'NO ACTION', onUpdate: 'NO ACTION' })
    return columns
  }

  function writeAttributes(table: Table, attributes: Attribute[], prefix: string[] = [], optional = false, keys: string[] = []) {
    for (const attr of attributes) {
      const path = [...prefix, attr.name]
      if (attr.kind === 'derived') {
        explanations.push(`El atributo derivado «${path.join('.')}» no se almacena en ${table.name}.`)
        continue
      }
      if (attr.isMultivalued) { pending.push({ table, attribute: attr, path }); continue }
      const start = table.columns.length
      if (attr.kind === 'composite') writeAttributes(table, attr.children ?? [], path, optional || attr.isOptional, keys)
      else column(table, attr.id, defaultType(portableTypes[attr.dataType ?? 'text']), path, optional || attr.isOptional, 'attribute')
      const written = table.columns.slice(start).map(({ id }) => id)
      if (attr.isKey) for (const id of written) if (!keys.includes(id)) keys.push(id)
      if (attr.isUnique) unique(table, written, attr.id)
    }
    return keys
  }

  function checkAttributes(attributes: Attribute[], owner: string, origin: string, parentIsKey = false) {
    const names = new Set<string>()
    for (const item of attributes) {
      usedIds.add(item.id)
      const name = normalized(item.name)
      if (names.has(name)) issue('ER002', `«${owner}» contiene más de un atributo llamado «${item.name}».`, origin)
      names.add(name)
      if ((item.isKey || parentIsKey) && (item.isMultivalued || item.kind === 'derived')) {
        issue('ER003', `«${item.name}» no puede formar parte de un identificador porque es derivado o multivaluado.`, origin)
      }
      if (item.kind === 'composite' && !item.children?.length) issue('ER006', `«${item.name}» es compuesto y no contiene subatributos.`, origin)
      if (item.children) checkAttributes(item.children, item.name, origin, parentIsKey || item.isKey)
    }
  }

  const names = new Set<string>()
  for (const entity of entities) {
    usedIds.add(entity.id)
    const name = normalized(entity.name)
    if (names.has(name)) issue('ER002', `Hay más de una entidad llamada «${entity.name}».`, entity.id)
    names.add(name)
    checkAttributes(entity.attributes, entity.name, entity.id)
    for (const id of entity.specialization?.subtypes ?? []) {
      inheritance.set(id, [...(inheritance.get(id) ?? []), entity])
    }
    if (!entity.weak) continue
    const relation = relationsById.get(entity.identifyingRelationshipId ?? '')
    const ownerId = relation?.ends.find((end) => end.entityId !== entity.id)?.entityId
    const owner = ownerId ? entityById.get(ownerId) : undefined
    if (!owner || !relation?.identifying || !relation.ends.some((end) => end.entityId === entity.id)) {
      issue('ER004', `La entidad débil «${entity.name}» necesita una relación de identificación con su propietaria.`, entity.id)
    } else identifying.set(entity.id, { owner, relation })
  }
  for (const relation of relationships) {
    usedIds.add(relation.id)
    checkAttributes(relation.attributes, relation.name, relation.id)
    if (relation.ends.some(({ min, max }) => min === null || max === null)) {
      issue('ER005', `Completa las cardinalidades de los dos extremos de «${relation.name}».`, relation.id)
    }
  }

  function buildEntity(entity: Entity): Table {
    const existing = tables.get(entity.id)
    if (existing) {
      if (processing.has(entity.id)) issue('ER007', `«${entity.name}» depende de sí misma a través de una jerarquía o identificación.`, entity.id)
      return existing
    }
    const table = newTable(entity.id, [entity.name], 'entity')
    processing.add(entity.id)
    tables.set(entity.id, table)
    const parents = inheritance.get(entity.id) ?? []
    const owner = identifying.get(entity.id)
    const inheritedKeys = parents.flatMap((parent) => foreign(table, buildEntity(parent), parent.id, parent.name, true, 'isa', true))
    const ownerKeys = owner ? foreign(table, buildEntity(owner.owner), owner.relation.id, owner.owner.name, true, 'identifies', true) : []
    const natural = writeAttributes(table, entity.attributes)
    for (const col of table.columns) if (natural.includes(col.id)) col.nullable = false
    if (entity.weak && !natural.length) issue('ER001', `Marca un discriminante en la entidad débil «${entity.name}».`, entity.id)
    if (entity.weak) {
      table.primaryKey = [...ownerKeys, ...inheritedKeys, ...natural]
      if (owner) explanations.push(`«${entity.name}» incorpora la clave de «${owner.owner.name}» y su discriminante. La FK de identificación usa ON DELETE CASCADE.`)
    } else if (parents.length) {
      table.primaryKey = inheritedKeys
      unique(table, natural, entity.id)
      explanations.push(`«${entity.name}» hereda la clave de ${parents.map(({ name }) => `«${name}»`).join(' y ')} mediante FK.`)
    } else if ((entity.keyStrategy ?? options.keyStrategy) === 'surrogate') {
      const surrogate = column(table, entity.id, defaultType('integer'), ['id'], false, 'surrogate')
      surrogate.autoIncrement = true
      table.primaryKey = [surrogate.id]
      unique(table, natural, entity.id)
      explanations.push(`«${entity.name}» se convierte en ${table.name} con una clave sustituta.`)
    } else {
      table.primaryKey = natural
      if (!natural.length) issue('ER001', `Marca un identificador en «${entity.name}» o elige claves sustitutas.`, entity.id)
      else explanations.push(`«${entity.name}» se convierte en ${table.name} y conserva su identificador natural.`)
    }
    for (const col of table.columns) if (table.primaryKey.includes(col.id)) col.nullable = false
    processing.delete(entity.id)
    return table
  }

  if (!entities.length) issue('ER000', 'Crea al menos una entidad antes de convertir.')
  entities.forEach(buildEntity)
  const identifyingIds = new Set([...identifying.values()].map(({ relation }) => relation.id))
  for (const relation of relationships) {
    const ends = relation.ends
    const left = tables.get(ends[0].entityId)
    const right = tables.get(ends[1].entityId)
    if (!left || !right || ends.some(({ min, max }) => min === null || max === null)) continue
    if (ends.some(({ min, max }) => (min ?? 0) > 1 || (typeof max === 'number' && max > 1))) {
      explanations.push(`Los límites exactos mayores que uno de «${relation.name}» requieren restricciones adicionales.`)
    }
    if (identifyingIds.has(relation.id)) {
      const dependent = entities.find((entity) => entity.identifyingRelationshipId === relation.id)
      const table = dependent && tables.get(dependent.id)
      if (table) writeAttributes(table, relation.attributes)
      continue
    }
    const leftMany = ends[0].max !== 1
    const rightMany = ends[1].max !== 1
    const endName = (index: number) => ends[index].role || entityById.get(ends[index].entityId)?.name || 'entidad'
    if (leftMany && rightMany) {
      const bridge = newTable(relation.id, [relation.name], 'relationship')
      bridge.primaryKey = [
        ...foreign(bridge, left, relation.id, endName(0), true, 'left'),
        ...foreign(bridge, right, relation.id, endName(1), true, 'right'),
      ]
      writeAttributes(bridge, relation.attributes)
      explanations.push(`La relación N:M «${relation.name}» genera la tabla intermedia ${bridge.name} con una clave primaria compuesta.`)
    } else {
      const oneToOne = !leftMany && !rightMany
      const minLeft = ends[0].min ?? 0
      const minRight = ends[1].min ?? 0
      const leftSize = entityById.get(ends[0].entityId)?.attributes.length ?? 0
      const rightSize = entityById.get(ends[1].entityId)?.attributes.length ?? 0
      const side = oneToOne ? Number(minRight > minLeft || (minRight === minLeft && rightSize < leftSize)) : Number(leftMany)
      const source = side ? right : left
      const target = side ? left : right
      const columns = foreign(source, target, relation.id, endName(1 - side), (ends[side].min ?? 0) > 0, 'relationship')
      if (oneToOne) unique(source, columns, relation.id)
      writeAttributes(source, relation.attributes, [], ends[side].min === 0)
      explanations.push(`«${relation.name}» (${oneToOne ? '1:1' : '1:N'}) añade una FK${oneToOne ? ' única' : ''} en ${source.name} hacia ${target.name}.`)
    }
  }
  for (const { table: owner, attribute, path } of pending) {
    const table = newTable(attribute.id, [owner.name, ...path], 'multivalued')
    const keys = foreign(table, owner, attribute.id, owner.name, true, 'multivalued', true)
    writeAttributes(table, [{ ...attribute, isMultivalued: false }])
    const values = table.columns.filter(({ id }) => !keys.includes(id))
    if (!values.length) issue('ER008', `El atributo multivaluado «${attribute.name}» necesita un valor almacenable.`, attribute.id)
    values.forEach((value) => { value.nullable = false })
    table.primaryKey = [...keys, ...values.map(({ id }) => id)]
    explanations.push(`«${attribute.name}» se almacena como filas de ${table.name}, vinculadas a ${owner.name}.`)
  }
  for (const table of model.tables) {
    table.uniques = table.uniques.filter(({ columns }) => !sameColumns(columns, table.primaryKey))
  }
  const validation = validateRelational(model)
  if (!errors.length && validation) issue('REL001', validation)
  if (model.tables.length > 500 || model.tables.some((table) => table.columns.length > 500 || table.foreignKeys.length > 500)) {
    issue('REL002', 'La conversión supera los límites del editor relacional.')
  }
  return { model, errors, explanations }
}
