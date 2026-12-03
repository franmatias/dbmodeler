import type { Annotation, HighlightedFragment } from './problemAnnotations'
import { MAX_PROBLEM_NOTES, MAX_PROBLEM_NOTE_LENGTH, type ProblemNoteCategory } from './problemNotes'
import { createAttribute, MAX_ER_ATTRIBUTES, MAX_ER_RELATIONSHIPS, newId, type ProjectFile, type Relationship } from './project'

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

export function erCandidates(fragments: HighlightedFragment[]) {
  const entities = new Map<string, { name: string; weak: boolean; include: boolean }>()
  const attributes = new Map<string, { name: string; owner: string }>()
  const relationships = new Map<string, { name: string; from: string; to: string }>()
  for (const { text, category } of fragments) {
    if (text.length > 120) continue
    const key = nameKey(text)
    if (category === 'entity' || category === 'weak') {
      const previous = entities.get(key)
      if (!previous || category === 'weak') entities.set(key, { name: previous?.name ?? text, weak: category === 'weak', include: true })
    }
    if (category === 'attribute' && !attributes.has(key)) attributes.set(key, { name: text, owner: '' })
    if (category === 'relationship' && !relationships.has(key)) relationships.set(key, { name: text, from: '', to: '' })
  }
  return { entities: [...entities.values()], attributes: [...attributes.values()], relationships: [...relationships.values()] }
}

export function addHighlightsToEr(project: ProjectFile, input: ReturnType<typeof erCandidates>) {
  const model = project.models.er
  const diagram = project.diagrams[0]
  const byName = new Map(model.entities.map((entity) => [nameKey(entity.name), entity]))
  const positions = new Map(diagram.nodes.map((node) => [node.elementId, node]))
  const count = { entities: 0, attributes: 0, relationships: 0, skipped: 0 }
  let slot = 0
  const lowest = Math.max(0, ...diagram.nodes.map(({ y }) => y), ...(diagram.notes ?? []).map(({ y }) => y))
  const startY = lowest < 70_000 ? lowest + 260 : -95_000
  const bound = (n: number) => Math.max(-100_000, Math.min(100_000, n))
  function place(id: string) {
    const existing = positions.get(id)
    if (existing) return existing
    const position = { elementId: id, x: 200 + (slot % 5) * 400, y: startY + Math.floor(slot / 5) * 260 }
    slot++
    diagram.nodes.push(position)
    positions.set(id, position)
    return position
  }

  for (const { name, weak, include } of input.entities) {
    if (!include || byName.has(nameKey(name))) continue
    if (model.entities.length >= 500) throw new Error('El modelo admite un máximo de 500 entidades.')
    const entity = { id: newId(), name, weak, attributes: [] }
    byName.set(nameKey(name), entity)
    model.entities.push(entity)
    place(entity.id)
    count.entities++
  }
  for (const { name, owner } of input.attributes) {
    const entity = byName.get(nameKey(owner))
    if (!entity) { count.skipped++; continue }
    if (entity.attributes.some((attribute) => nameKey(attribute.name) === nameKey(name))) continue
    if (entity.attributes.length >= MAX_ER_ATTRIBUTES) throw new Error(`La entidad «${entity.name}» no admite más atributos.`)
    entity.attributes.push(createAttribute(name))
    place(entity.id)
    count.attributes++
  }
  for (const { name, from, to } of input.relationships) {
    const a = byName.get(nameKey(from))
    const b = byName.get(nameKey(to))
    if (!a || !b) { count.skipped++; continue }
    const sameEnds = (rel: Relationship) => {
      const [left, right] = rel.ends
      return (left.entityId === a.id && right.entityId === b.id) || (left.entityId === b.id && right.entityId === a.id)
    }
    const related = model.relationships.filter(sameEnds)
    if (related.some((rel) => nameKey(rel.name) === nameKey(name))) continue
    if (model.relationships.length >= MAX_ER_RELATIONSHIPS) throw new Error('El modelo admite un máximo de 1000 relaciones.')
    const id = newId()
    model.relationships.push({ id, name, attributes: [], ends: [
      { entityId: a.id, min: null, max: null }, { entityId: b.id, min: null, max: null },
    ] })
    const first = place(a.id)
    const last = place(b.id)
    diagram.nodes.push({ elementId: id, x: bound((first.x + last.x) / 2 + (a.id === b.id ? 230 : 0)),
      y: bound((first.y + last.y) / 2 + related.length * 100) })
    count.relationships++
  }
  return count
}
