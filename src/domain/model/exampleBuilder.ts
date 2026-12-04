import { convertEr } from './convert'
import { createAttribute, createProject, newId, type Attribute, type Entity, type ProjectFile, type Relationship } from './project'

export type AttributeSpec = Pick<Attribute, 'name'> & Partial<Omit<Attribute, 'id' | 'name'>>
export type EntitySpec = { name: string; x: number; y: number; attributes: AttributeSpec[]; weak?: boolean }
export type LinkSpec = { name: string; a: string; b: string; aMax: 1 | 'N'; bMax: 1 | 'N'; aMin?: 0 | 1; bMin?: 0 | 1;
  offset?: number; identifying?: boolean; attributes?: AttributeSpec[]; roles?: [string, string] }

export const key = (name: string): AttributeSpec => ({ name, isKey: true, dataType: 'integer' })
export const text = (name: string): AttributeSpec => ({ name, dataType: 'text' })
export const date = (name: string): AttributeSpec => ({ name, dataType: 'date' })
export const decimal = (name: string): AttributeSpec => ({ name, dataType: 'decimal' })
export const node = (name: string, x: number, y: number, attributes: AttributeSpec[], weak = false): EntitySpec => ({ name, x, y, attributes, weak })
export const link = (name: string, a: string, b: string, aMax: 1 | 'N', bMax: 1 | 'N', options: Partial<LinkSpec> = {}): LinkSpec =>
  ({ name, a, b, aMax, bMax, ...options })

export function build(name: string, description: string, entities: EntitySpec[], links: LinkSpec[]): ProjectFile {
  const project = createProject(name)
  project.project.description = description
  const view = project.diagrams[0]
  const model = project.models.er
  function makeAttributes(specs: AttributeSpec[]) {
    return specs.map((spec) => ({ ...createAttribute(spec.name), ...spec }))
  }
  const positions = new Map(entities.map((spec) => {
    const entity: Entity = { id: newId(), name: spec.name, weak: !!spec.weak, attributes: makeAttributes(spec.attributes) }
    model.entities.push(entity)
    view.nodes.push({ elementId: entity.id, x: spec.x, y: spec.y })
    return [spec.name, { entity, x: spec.x, y: spec.y }]
  }))
  for (const spec of links) {
    const a = positions.get(spec.a)!
    const b = positions.get(spec.b)!
    const relation: Relationship = { id: newId(), name: spec.name, identifying: spec.identifying, attributes: makeAttributes(spec.attributes ?? []), ends: [
      { entityId: a.entity.id, min: spec.aMin ?? 0, max: spec.aMax, role: spec.roles?.[0] },
      { entityId: b.entity.id, min: spec.bMin ?? 1, max: spec.bMax, role: spec.roles?.[1] },
    ] }
    model.relationships.push(relation)
    if (spec.identifying) b.entity.identifyingRelationshipId = relation.id
    view.nodes.push({ elementId: relation.id, x: (a.x + b.x) / 2 + (a === b ? 230 : 0), y: (a.y + b.y) / 2 + (spec.offset ?? 0) })
  }
  const conversion = convertEr(project)
  if (conversion.errors.length) throw new Error(conversion.errors[0].text)
  project.models.relational = conversion.model
  return project
}
