import type { Annotation, HighlightedFragment } from './problemAnnotations'
import { MAX_PROBLEM_NOTES, MAX_PROBLEM_NOTE_LENGTH, type ProblemNoteCategory } from './problemNotes'
import { createAttribute, MAX_ER_ATTRIBUTES, MAX_ER_RELATIONSHIPS, newId, type ProjectFile, type Relationship } from './project'
import { analysisNameKey, type AnalysisNotes } from './analysisNotes'

const noteCategories: Record<Annotation, ProblemNoteCategory> = {
  entity: 'entities', weak: 'entities', attribute: 'attributes', relationship: 'relationships', hierarchy: 'hierarchies', rule: 'rules',
}
const nameKey = (name: string) => name.trim().normalize('NFC').toLowerCase()

export function copyHighlightsToNotes(project: ProjectFile['project'], fragments: HighlightedFragment[]) {
  let added = 0
  let skipped = 0
  const notes = project.problemNotes ??= {}
  for (const { category, text } of fragments) {
    const list = notes[noteCategories[category]] ??= []
    if (list.some((item) => nameKey(item) === nameKey(text))) continue
    if (list.length >= MAX_PROBLEM_NOTES || text.length > MAX_PROBLEM_NOTE_LENGTH) { skipped++; continue }
    list.push(text)
    added++
  }
  return { added, skipped }
}

export const transferKey = {
  entity: (id: string) => 'entity:' + id,
  attribute: (id: string, name: string) => 'attribute:' + id + ':' + analysisNameKey(name),
  relationship: (id: string) => 'relationship:' + id,
  hierarchy: (id: string) => 'hierarchy:' + id,
}

export function addAnalysisNotesToEr(project: ProjectFile, notes: AnalysisNotes, selected: ReadonlySet<string>) {
  const model = project.models.er
  const diagram = project.diagrams[0]
  const byName = new Map(model.entities.map((entity) => [analysisNameKey(entity.name), entity]))
  const positions = new Map(diagram.nodes.map((node) => [node.elementId, node]))
  const byNote = new Map(notes.entities.map(({ id, name }) => [id, byName.get(analysisNameKey(name))]))
  const count = { entities: 0, attributes: 0, relationships: 0, hierarchies: 0, skipped: 0 }
  const lowest = Math.max(0, ...diagram.nodes.map(({ y }) => y), ...(diagram.notes ?? []).map(({ y }) => y))
  const startY = lowest < 70_000 ? lowest + 260 : -95_000
  const bound = (n: number) => Math.max(-100_000, Math.min(100_000, n))
  let slot = 0
  function place(id: string) {
    const existing = positions.get(id)
    if (existing) return existing
    const position = { elementId: id, x: 200 + (slot % 5) * 400, y: startY + Math.floor(slot / 5) * 260 }
    slot++
    diagram.nodes.push(position)
    positions.set(id, position)
    return position
  }

  for (const { id, name, weak } of notes.entities) {
    if (byNote.get(id) || !selected.has(transferKey.entity(id))) continue
    if (model.entities.length >= 500) throw new Error('El modelo admite un máximo de 500 entidades.')
    const entity = { id: newId(), name, weak: !!weak, attributes: [] }
    byNote.set(id, entity)
    model.entities.push(entity)
    place(entity.id)
    count.entities++
  }
  for (const { id, attributes } of notes.entities) {
    const entity = byNote.get(id)
    for (const name of attributes) {
      if (!selected.has(transferKey.attribute(id, name))) continue
      if (!entity) { count.skipped++; continue }
      if (entity.attributes.some((attribute) => analysisNameKey(attribute.name) === analysisNameKey(name))) continue
      if (entity.attributes.length >= MAX_ER_ATTRIBUTES) throw new Error(`La entidad «${entity.name}» no admite más atributos.`)
      entity.attributes.push(createAttribute(name))
      place(entity.id)
      count.attributes++
    }
  }
  for (const item of notes.relationships) {
    if (!selected.has(transferKey.relationship(item.id))) continue
    const [left, right] = item.ends
    const a = byNote.get(left.entityId)
    const b = byNote.get(right.entityId)
    if (!a || !b) { count.skipped++; continue }
    const related = model.relationships.filter(({ ends: [first, second] }) =>
      (first.entityId === a.id && second.entityId === b.id) || (first.entityId === b.id && second.entityId === a.id))
    if (related.some(({ name }) => analysisNameKey(name) === analysisNameKey(item.name))) continue
    if (model.relationships.length >= MAX_ER_RELATIONSHIPS) throw new Error('El modelo admite un máximo de 1000 relaciones.')
    const ends: Relationship['ends'] = [{ ...left, entityId: a.id }, { ...right, entityId: b.id }]
    const id = newId()
    model.relationships.push({ id, name: item.name, attributes: [], ends,
      exactConstraints: ends.some(({ min, max }) => (min ?? 0) > 1 || (typeof max === 'number' && max > 1)) })
    const first = place(a.id)
    const last = place(b.id)
    diagram.nodes.push({ elementId: id, x: bound((first.x + last.x) / 2 + (a.id === b.id ? 230 : 0)),
      y: bound((first.y + last.y) / 2 + related.length * 100) })
    count.relationships++
  }

  const specializations = new Map(model.entities.map(({ id, specialization }) => [id, specialization?.subtypes ?? []]))
  function reaches(start: string, target: string) {
    const pending = [start]
    const visited = new Set<string>()
    while (pending.length) {
      const current = pending.pop()!
      if (current === target) return true
      if (visited.has(current)) continue
      visited.add(current)
      pending.push(...specializations.get(current) ?? [])
    }
    return false
  }
  for (const item of notes.hierarchies) {
    if (!selected.has(transferKey.hierarchy(item.id))) continue
    const parent = byNote.get(item.parent)
    const children = item.children.map((id) => byNote.get(id))
    const subtypes = children.flatMap((child) => child ? [child.id] : [])
    if (!parent || subtypes.length !== children.length) { count.skipped++; continue }
    if (parent.specialization) {
      const current = parent.specialization
      if (current.kind !== item.kind || current.total !== item.total || subtypes.length !== current.subtypes.length
        || subtypes.some((id) => !current.subtypes.includes(id))) count.skipped++
      continue
    }
    if (subtypes.some((id) => reaches(id, parent.id))) { count.skipped++; continue }
    parent.specialization = { kind: item.kind, total: item.total, subtypes }
    specializations.set(parent.id, subtypes)
    place(parent.id)
    subtypes.forEach(place)
    count.hierarchies++
  }
  return count
}
