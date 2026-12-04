
import * as v from 'valibot'
import { relationalSchema, validateRelational } from './relational'
import { sqlDialects } from './sqlDialects'
import { algorithms } from '../layout'
import { MAX_PROBLEM_NOTES, MAX_PROBLEM_NOTE_LENGTH, problemNoteCategories, type ProblemNoteCategory } from './problemNotes'
import { highlightExampleStatement } from './problemAnnotations'
import { analysisNotesSchema } from './analysisNotes'

const id = v.pipe(v.string(), v.minLength(1), v.maxLength(120))
const name = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(120))
const date = v.pipe(v.string(), v.isoTimestamp())
const coordinate = v.pipe(v.number(), v.finite(), v.minValue(-100000), v.maxValue(100000))
export const logicalTypes = ['text', 'integer', 'decimal', 'date', 'datetime', 'boolean'] as const
export const MAX_ER_ATTRIBUTES = 100
export const MAX_ER_RELATIONSHIPS = 1000
const attributeShape = {
  id, name, kind: v.picklist(['simple', 'composite', 'derived']),
  isKey: v.boolean(), isUnique: v.boolean(), isMultivalued: v.boolean(), isOptional: v.boolean(),
  dataType: v.optional(v.picklist(logicalTypes)),
  derivation: v.optional(v.string()),
}
export interface Attribute extends v.InferOutput<v.ObjectSchema<typeof attributeShape, undefined>> {
  children?: Attribute[]
}
const attribute: v.GenericSchema<unknown, Attribute> = v.lazy(() => v.object({
  ...attributeShape,
  children: v.optional(v.pipe(v.array(attribute), v.maxLength(MAX_ER_ATTRIBUTES))),
}))
const attributes = v.pipe(v.array(attribute), v.maxLength(MAX_ER_ATTRIBUTES))
const specialization = v.object({
  kind: v.picklist(['disjoint', 'overlapping']),
  total: v.boolean(),
  subtypes: v.pipe(v.array(id), v.maxLength(499)),
})
const entity = v.object({
  id, name, weak: v.boolean(), identifyingRelationshipId: v.optional(id),
  description: v.optional(v.string()), attributes,
  keyStrategy: v.optional(v.picklist(['natural', 'surrogate'])),
  specialization: v.optional(specialization),
})
const cardinality = v.pipe(v.number(), v.safeInteger(), v.minValue(0))
const end = v.object({
  entityId: id, role: v.optional(v.pipe(v.string(), v.maxLength(120))),
  min: v.nullable(cardinality),
  max: v.nullable(v.union([v.literal('N'), v.pipe(cardinality, v.minValue(1))])),
})
const relationship = v.object({
  id, name, attributes, identifying: v.optional(v.boolean()),
  exactConstraints: v.optional(v.boolean()),
  ends: v.tuple([end, end]),
})
const er = v.object({
  entities: v.pipe(v.array(entity), v.maxLength(500)),
  relationships: v.pipe(v.array(relationship), v.maxLength(MAX_ER_RELATIONSHIPS)),
})
const color = v.pipe(v.string(), v.regex(/^#[0-9a-f]{6}$/i))
const point = v.object({ x: coordinate, y: coordinate })
const positioned = v.object({ elementId: id, x: coordinate, y: coordinate })
const appearance = v.object({
  background: v.optional(color),
  stroke: v.optional(color),
  grid: v.optional(v.picklist(['dots', 'lines', 'none'])),
  weight: v.optional(v.picklist(['fine', 'normal', 'bold'])),
  shape: v.optional(v.picklist(['classic', 'rounded'])),
  connections: v.optional(v.picklist(['solid', 'dashed'])),
  attributeSymbol: v.optional(v.picklist(['ellipse', 'circle'])),
})
const diagram = v.object({
  id, name, model: v.literal('er'),
  viewport: v.object({ x: coordinate, y: coordinate, zoom: v.pipe(v.number(), v.minValue(.001), v.maxValue(3)) }),
  nodes: v.pipe(v.array(v.object({ elementId: id, x: coordinate, y: coordinate })), v.maxLength(1500)),
  edges: v.pipe(v.array(v.object({ elementId: id })), v.maxLength(1000)),
  attributeOffsets: v.optional(v.array(v.object({ elementId: id, x: coordinate, y: coordinate }))),
  notes: v.optional(v.pipe(v.array(v.object({ id, text: name, x: coordinate, y: coordinate })), v.maxLength(500))),
  appearance: v.optional(appearance),
  layout: v.optional(v.object({
    junctions: v.pipe(v.array(positioned), v.maxLength(500)),
    routes: v.array(v.object({ key: v.pipe(v.string(), v.maxLength(400)), points: v.pipe(v.array(point), v.minLength(2)), label: v.optional(point) })),
  })),
})
const relCoordinate = v.pipe(v.number(), v.finite(), v.minValue(-1000000), v.maxValue(1000000))
const relationalLayout = v.object({
  algorithm: v.picklist(algorithms),
  positions: v.pipe(v.array(v.object({ id, x: relCoordinate, y: relCoordinate })), v.maxLength(500)),
  display: v.optional(v.object({ types: v.boolean(), keys: v.boolean(), compact: v.boolean() })),
})
const schema = v.object({
  format: v.literal('dbmodeler-project'), formatVersion: v.literal('1.0.0'),
  generator: v.object({ name, version: id }),
  project: v.object({
    id, name, createdAt: date, updatedAt: date, locale: v.picklist(['es', 'en']),
    description: v.optional(v.string()), descriptionHtml: v.optional(v.string()),
    analysisNotes: v.optional(analysisNotesSchema),
    analysisErDraft: v.optional(v.pipe(v.array(v.pipe(v.string(), v.maxLength(400))), v.maxLength(10300))),
    exerciseKind: v.optional(v.picklist(['reverse', 'normalization', 'statement', 'annotated'])),
    reverseSql: v.optional(v.pipe(v.string(), v.maxLength(1048576))),
    problemNotes: v.optional(v.record(
      v.picklist(Object.keys(problemNoteCategories) as ProblemNoteCategory[]),
      v.pipe(v.array(v.pipe(v.string(), v.maxLength(MAX_PROBLEM_NOTE_LENGTH))), v.maxLength(MAX_PROBLEM_NOTES)),
    )),
    author: v.optional(v.object({ name: v.optional(name) })),
    tags: v.optional(v.array(name)), license: v.optional(name),
  }),
  settings: v.object({
    sqlDialect: v.picklist(sqlDialects),
    sql: v.object({
      quoteIdentifiers: v.boolean(), keywordCase: v.picklist(['upper', 'lower']),
      comments: v.boolean(), engine: v.picklist(['auto', 'dbml', 'native']),
    }),
    naming: v.picklist(['snake_case', 'camelCase', 'PascalCase']),
    notation: v.object({ preset: v.literal('chenClassic') }),
    fkSuffix: v.string(), pluralTables: v.boolean(), keyStrategy: v.picklist(['natural', 'surrogate']),
    isaStrategy: v.picklist(['superAndSubTables', 'singleTable', 'concreteTables']),
  }),
  models: v.strictObject({ er, relational: v.optional(relationalSchema) }),
  normalization: v.optional(v.object({
    description: v.optional(v.string()),
    relation: v.pipe(v.string(), v.maxLength(120)),
    attributes: v.pipe(v.string(), v.maxLength(2000)),
    dependencies: v.pipe(v.string(), v.maxLength(12000)),
    atomic: v.nullable(v.boolean()),
  })),
  relationalLayout: v.optional(relationalLayout),
  diagrams: v.pipe(v.array(diagram), v.minLength(1), v.maxLength(20)),
})

export type ProjectFile = v.InferOutput<typeof schema>
export type Entity = v.InferOutput<typeof entity>
export type Relationship = v.InferOutput<typeof relationship>
export type RelationshipEnd = v.InferOutput<typeof end>
export type Specialization = v.InferOutput<typeof specialization>
export const MAX_NOTES = 500
export type Diagram = v.InferOutput<typeof diagram>
export type DiagramAppearance = v.InferOutput<typeof appearance>
export type RelationalDiagramLayout = v.InferOutput<typeof relationalLayout>
export const MAX_FILE_BYTES = 5 * 1024 * 1024

export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  let timestamp = Date.now()
  for (let index = 5; index >= 0; index--) {
    bytes[index] = timestamp % 256
    timestamp = Math.floor(timestamp / 256)
  }
  bytes[6] = 0x70 | (bytes[6] & 15)
  bytes[8] = 0x80 | (bytes[8] & 63)
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

export function createProject(title: string): ProjectFile {
  const now = new Date().toISOString()
  return {
    format: 'dbmodeler-project',
    formatVersion: '1.0.0',
    generator: { name: 'DBModeler', version: '0.1.0' },
    project: { id: newId(), name: title.trim(), createdAt: now, updatedAt: now, locale: 'es' },
    settings: {
      sqlDialect: 'mysql', sql: { quoteIdentifiers: true, keywordCase: 'upper', comments: true, engine: 'auto' },
      naming: 'snake_case', notation: { preset: 'chenClassic' }, fkSuffix: '_id',
      pluralTables: false, keyStrategy: 'natural', isaStrategy: 'superAndSubTables',
    },
    models: { er: { entities: [], relationships: [] } },
    diagrams: [{ id: newId(), name: 'Principal', model: 'er', viewport: { x: 0, y: 0, zoom: 1 }, nodes: [], edges: [] }],
  }
}

export function copyProject(source: ProjectFile, title: string) {
  const copy = structuredClone(source)
  copy.project = { ...copy.project, ...createProject(title).project }
  return copy
}

export function createAttribute(title: string): Attribute {
  return { id: newId(), name: title, kind: 'simple', isKey: false, isOptional: false,
    isUnique: false, isMultivalued: false, dataType: 'text' }
}

export function exampleProject() {
  const project = createProject('Clientes y pedidos')
  project.project.description = [
    'Una empresa quiere consultar qué pedidos ha realizado cada cliente y quién hizo un pedido concreto. El ejercicio abarca la cabecera de los pedidos.',
    'De cada cliente se registra un identificador entero único y su nombre. Cada pedido tiene un número único para toda la empresa y una fecha obligatoria. Dos clientes pueden compartir nombre y varios pedidos pueden tener la misma fecha.',
    'Un cliente recién registrado puede tener cero pedidos. Con el tiempo puede realizar varios. Cada pedido pertenece obligatoriamente a un único cliente desde el momento en que se registra.',
    'Comprueba que el diseño admite un cliente con dos pedidos realizados el mismo día y otro cliente sin compras. Representa las claves y los dos extremos de la relación. Convierte el diagrama a relacional y localiza dónde se guarda la referencia al cliente.',
  ].join('\n\n')
  highlightExampleStatement(project, {
    entity: ['cliente', 'clientes', 'pedido', 'pedidos'],
    attribute: ['identificador', 'nombre', 'número', 'fecha'],
    relationship: ['realizar', 'pertenece'],
    rule: ['cero pedidos', 'obligatoriamente', 'único'],
  })
  const customer: Entity = { id: newId(), name: 'Cliente', weak: false, attributes: [
    { ...createAttribute('id_cliente'), isKey: true, dataType: 'integer' },
    createAttribute('nombre'),
  ] }
  const order: Entity = { id: newId(), name: 'Pedido', weak: false, attributes: [
    { ...createAttribute('id_pedido'), isKey: true, dataType: 'integer' },
    { ...createAttribute('fecha'), dataType: 'date' },
  ] }
  const ordering: Relationship = { id: newId(), name: 'realiza', attributes: [], ends: [
    { entityId: customer.id, min: 0, max: 'N' }, { entityId: order.id, min: 1, max: 1 },
  ] }
  project.models.er = { entities: [customer, order], relationships: [ordering] }
  project.diagrams[0].nodes = [
    { elementId: customer.id, x: 160, y: 200 }, { elementId: order.id, x: 560, y: 200 },
    { elementId: ordering.id, x: 360, y: 200 },
  ]
  return project
}

function checkJson(root: unknown) {
  const queue = [{ value: root, depth: 0 }]
  while (queue.length) {
    const { value, depth } = queue.pop()!
    if (!value || typeof value !== 'object') continue
    if (depth > 32) throw new Error('El archivo supera el nivel máximo de anidamiento.')
    for (const [key, child] of Object.entries(value)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) throw new Error('El archivo contiene una clave JSON no permitida.')
      if (child !== null && typeof child === 'object') queue.push({ value: child, depth: depth + 1 })
    }
  }
}

export function parseProject(input: string): ProjectFile {
  if (new TextEncoder().encode(input).length > MAX_FILE_BYTES) throw new Error('El archivo supera los 5 MB.')
  let raw: unknown
  try { raw = JSON.parse(input) } catch { throw new Error('El archivo no contiene un JSON válido.') }
  checkJson(raw)
  if (raw && typeof raw === 'object' && 'formatVersion' in raw && raw.formatVersion !== '1.0.0') {
    throw new Error('Esta versión del formato DBModeler todavía no es compatible.')
  }
  if (raw && typeof raw === 'object' && ['links', 'outputs', 'integrity'].some((key) => key in raw)) {
    throw new Error('Esta edición admite archivos de proyecto con modelo ER y sin salidas, enlaces de conversión ni firma de integridad.')
  }
  const result = v.safeParse(schema, raw)
  if (!result.success) {
    const path = result.issues[0]?.path?.map((part) => part.key).join('.')
    throw new Error(path ? `Estructura de proyecto incompatible en «${path}».` : 'El documento no tiene un formato de proyecto compatible.')
  }
  const document = result.output
  const { entities, relationships } = document.models.er
  const ids = new Set([document.project.id])
  const attributeIds = new Set<string>()
  const add = (value: string) => {
    if (ids.has(value)) throw new Error(`El identificador «${value}» está repetido.`)
    ids.add(value)
  }
  const visit = (items: Attribute[]) => {
    for (const item of items) {
      add(item.id)
      attributeIds.add(item.id)
      visit(item.children ?? [])
    }
  }
  const entityIds = new Set(entities.map(({ id }) => id))
  const relationshipIds = new Set(relationships.map(({ id }) => id))
  const elements = new Set([...entityIds, ...relationshipIds])
  for (const item of entities) {
    add(item.id)
    if (item.identifyingRelationshipId && !relationships.some((rel) =>
      rel.id === item.identifyingRelationshipId && rel.identifying && rel.ends.some((end) => end.entityId === item.id))) {
      throw new Error('Una entidad tiene una relación de identificación inválida.')
    }
    visit(item.attributes)
  }
  for (const item of relationships) {
    add(item.id)
    if (item.ends.some(({ entityId }) => !entityIds.has(entityId))) throw new Error('Una relación apunta a una entidad inexistente.')
    if (item.ends.some(({ min, max }) => min !== null && typeof max === 'number' && min > max)) throw new Error('El mínimo de una cardinalidad supera el máximo.')
    visit(item.attributes)
  }
  const relational = document.models.relational
  if (relational) {
    for (const table of relational.tables) {
      add(table.id)
      table.columns.forEach((column) => add(column.id))
      table.foreignKeys.forEach((key) => add(key.id))
    }
    const error = validateRelational(relational)
    if (error) throw new Error(error)
  }
  if (document.relationalLayout) {
    const tableIds = new Set(relational?.tables.map(({ id }) => id))
    const located = new Set<string>()
    for (const { id } of document.relationalLayout.positions) {
      if (!tableIds.has(id) || located.has(id)) throw new Error('El diagrama relacional contiene posiciones inválidas.')
      located.add(id)
    }
  }
  const subtypes = new Map(entities.map(({ id, specialization }) => [id, specialization?.subtypes ?? []]))
  const visiting = new Set<string>()
  const visited = new Set<string>()
  function visitSpecialization(id: string) {
    if (visited.has(id)) return
    const children = subtypes.get(id)
    if (!children || new Set(children).size !== children.length || visiting.has(id)) {
      throw new Error('El diagrama contiene una especialización cíclica o inválida.')
    }
    visiting.add(id)
    children.forEach(visitSpecialization)
    visiting.delete(id)
    visited.add(id)
  }
  entityIds.forEach(visitSpecialization)
  for (const item of document.diagrams) {
    add(item.id)
    const located = new Set<string>()
    for (const node of item.nodes) {
      if (!elements.has(node.elementId) || located.has(node.elementId)) throw new Error('El diagrama contiene una posición duplicada o inválida.')
      located.add(node.elementId)
    }
    for (const edge of item.edges) {
      if (!relationshipIds.has(edge.elementId)) throw new Error('El diagrama contiene una conexión inválida.')
    }
    const offsets = new Set<string>()
    for (const { elementId } of item.attributeOffsets ?? []) {
      if (!attributeIds.has(elementId) || offsets.has(elementId)) throw new Error('El diagrama contiene una posición de atributo inválida.')
      offsets.add(elementId)
    }
    for (const note of item.notes ?? []) add(note.id)
  }
  return document
}

export function filename(title: string) {
  return title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '') || 'proyecto'
}
