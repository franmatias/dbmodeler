import * as v from 'valibot'

export const MAX_ANALYSIS_ITEMS = 100
export const MAX_ANALYSIS_NAME = 120
const id = v.pipe(v.string(), v.minLength(1), v.maxLength(120))
const name = v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(MAX_ANALYSIS_NAME))
const count = v.pipe(v.number(), v.safeInteger(), v.minValue(0))
const end = v.object({ entityId: id, min: v.nullable(count), max: v.nullable(v.union([v.literal('N'), v.pipe(count, v.minValue(1))])) })
const plan = v.object({
  entities: v.pipe(v.array(v.object({ id, name, weak: v.optional(v.boolean()),
    attributes: v.pipe(v.array(name), v.maxLength(MAX_ANALYSIS_ITEMS)) })), v.maxLength(MAX_ANALYSIS_ITEMS)),
  relationships: v.pipe(v.array(v.object({ id, name, ends: v.tuple([end, end]) })), v.maxLength(MAX_ANALYSIS_ITEMS)),
  hierarchies: v.pipe(v.array(v.object({ id, parent: id, children: v.pipe(v.array(id), v.minLength(1), v.maxLength(MAX_ANALYSIS_ITEMS)),
    kind: v.picklist(['disjoint', 'overlapping']), total: v.boolean() })), v.maxLength(MAX_ANALYSIS_ITEMS)),
})

export type AnalysisNotes = v.InferOutput<typeof plan>
export type AnalysisRelation = AnalysisNotes['relationships'][number]
export type AnalysisHierarchy = AnalysisNotes['hierarchies'][number]
export const emptyAnalysisNotes = (): AnalysisNotes => ({ entities: [], relationships: [], hierarchies: [] })
export const analysisNameKey = (name: string) => name.trim().normalize('NFC').toLocaleLowerCase('es')

export function validAnalysisNotes(notes: AnalysisNotes) {
  const ids = new Set(notes.entities.map(({ id }) => id))
  const names = new Set(notes.entities.map(({ name }) => analysisNameKey(name)))
  if (ids.size !== notes.entities.length || names.size !== notes.entities.length) return false
  for (const entity of notes.entities) {
    if (new Set(entity.attributes.map(analysisNameKey)).size !== entity.attributes.length) return false
  }
  const allIds = [...ids, ...notes.relationships.map(({ id }) => id), ...notes.hierarchies.map(({ id }) => id)]
  if (new Set(allIds).size !== allIds.length) return false
  if (notes.relationships.some(({ ends }) => ends.some(({ entityId, min, max }) =>
    !ids.has(entityId) || (min !== null && typeof max === 'number' && min > max),
  ))) return false

  const childrenByParent = new Map(notes.hierarchies.map(({ parent, children }) => [parent, children]))
  if (childrenByParent.size !== notes.hierarchies.length) return false
  const visited = new Set<string>()
  const visiting = new Set<string>()
  function visit(entity: string): boolean {
    if (!ids.has(entity) || visiting.has(entity)) return false
    if (visited.has(entity)) return true
    const children = childrenByParent.get(entity) ?? []
    if (new Set(children).size !== children.length) return false
    visiting.add(entity)
    if (!children.every(visit)) return false
    visiting.delete(entity)
    visited.add(entity)
    return true
  }
  return [...childrenByParent.keys()].every(visit)
}

export const analysisNotesSchema = v.pipe(plan, v.check(validAnalysisNotes, 'Las notas contienen asignaciones, cardinalidades o jerarquías incompatibles.'))

export function analysisNotesSummary(notes?: AnalysisNotes) {
  if (!notes) return []
  const names = new Map(notes.entities.map(({ id, name }) => [id, name]))
  const sections = [
    { title: 'Entidades y atributos', entries: notes.entities.map(({ name, attributes }) =>
      attributes.length ? `${name} (${attributes.join(', ')})` : name) },
    { title: 'Relaciones y cardinalidades', entries: notes.relationships.map(({ name, ends }) =>
      `${name} — ${ends.map(({ entityId, min, max }) => `${names.get(entityId)} (${min ?? '?'}, ${max ?? '?'})`).join(' / ')}`) },
    { title: 'Jerarquías', entries: notes.hierarchies.map(({ parent, children, kind, total }) =>
      `${names.get(parent)} → ${children.map((id) => names.get(id)).join(', ')} (${kind === 'disjoint' ? 'disjunta' : 'solapada'}, ${total ? 'total' : 'parcial'})`) },
  ]
  return sections.filter(({ entries }) => entries.length)
}
