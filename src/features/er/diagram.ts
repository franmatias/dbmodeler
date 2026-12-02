
import type { Attribute, Diagram, ProjectFile, Relationship, RelationshipEnd } from '../../domain/model/project'
export type Point = { x: number; y: number }
export type CanvasNode = Point & { id: string; name: string; relationship: boolean; double: boolean; attributes: Attribute[] }
type AttributeNode = Point & { item: Attribute; from: Point; parentAttribute: boolean; ownerId: string; label: string }
type Edge = { key: string; from: Point; to: Point; text: string; label: Point; entity: Point; end: RelationshipEnd; exact: boolean }

export function getNodes(document: ProjectFile, diagram: Diagram): CanvasNode[] {
  const positions = new Map(diagram.nodes.map((node) => [node.elementId, node]))
  const { entities, relationships } = document.models.er
  const getPosition = (id: string, index: number) => positions.get(id) ?? {
    x: 150 + (index % 4) * 225, y: 145 + Math.floor(index / 4) * 235,
  }
  return [
    ...entities.map((item, index) => ({ ...getPosition(item.id, index), id: item.id, name: item.name,
      relationship: false, double: item.weak, attributes: item.attributes })),
    ...relationships.map((item, index) => ({ ...getPosition(item.id, index + entities.length), id: item.id, name: item.name,
      relationship: true, double: item.identifying ?? false, attributes: item.attributes })),
  ]
}

export function getAttributeNodes(nodes: CanvasNode[], diagram: Diagram, preview: Record<string, Point> = {}) {
  const visible: AttributeNode[] = []
  const offsets = new Map(diagram.attributeOffsets?.map((point) => [point.elementId, point]))
  function branch(attrs: Attribute[], parent: Point, owner: CanvasNode, depth: number) {
    attrs.forEach((item, index) => {
      const row = Math.floor(index / 3)
      const width = Math.min(3, attrs.length - row * 3)
      const direction = owner.relationship ? 1 : -1
      const offset = offsets.get(item.id)
      const x = preview[item.id]?.x ?? parent.x + (offset?.x ?? (index % 3 - (width - 1) / 2) * 135)
      const y = preview[item.id]?.y ?? parent.y + (offset?.y ?? direction * ((depth ? 65 : 97) + row * 62))
      const node = { item, ownerId: owner.id, from: parent, parentAttribute: depth > 0, x, y, label: shortName(item.name, 16) }
      visible.push(node)
      if (item.kind === 'composite') branch(item.children ?? [], node, owner, depth + 1)
    })
  }
  for (const node of nodes) branch(node.attributes, node, node, 0)
  return visible
}

export function getEdges(document: ProjectFile, nodes: CanvasNode[]) {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const edges: Edge[] = []
  for (const relationship of document.models.er.relationships) {
    const relation = byId.get(relationship.id)
    if (!relation) continue
    const reflexive = relationship.ends[0].entityId === relationship.ends[1].entityId
    relationship.ends.forEach((end, index) => {
      const node = byId.get(end.entityId)
      if (!node) return
      const separation = reflexive ? (index ? -1 : 1) : 0
      const from = { x: node.x, y: node.y + separation * 20 }
      const to = { x: relation.x, y: relation.y + separation * 25 }
      const label = { x: from.x + (to.x - from.x) * .44, y: from.y + (to.y - from.y) * .44 + (index ? -12 : 17) }
      const exact = displaysExactCardinalities(relationship)
      edges.push({ key: `${relationship.id}:${index}`, from, to, label, exact, entity: node, end,
        text: cardinalityLabel(end, exact) })
    })
  }
  return edges
}

export function displaysExactCardinalities(relation: Relationship) {
  return relation.exactConstraints ?? relation.ends.some(({ min, max }) => (min ?? 0) > 1 || (typeof max === 'number' && max > 1))
}

export function cardinalityLabel(end: RelationshipEnd, exact: boolean) {
  const role = end.role ? shortName(end.role, 12) : ''
  return exact ? `${role ? role + ' ' : ''}(${end.min ?? '?'}, ${end.max ?? '?'})` : role
}

export function markerTransform(edge: Edge, route?: Point[]) {
  let start = edge.from
  let next = edge.to
  if (route && route.length >= 2) {
    const distance = (point: Point) => Math.hypot(point.x - edge.entity.x, point.y - edge.entity.y)
    const index = distance(route[0]) <= distance(route.at(-1)!) ? 0 : route.length - 1
    start = route[index]
    next = route[index === 0 ? 1 : index - 1]
  }
  const dx = next.x - start.x
  const dy = next.y - start.y
  if (!dx && !dy) return undefined
  if (!route) {
    const distanceX = dx ? (edge.entity.x + Math.sign(dx) * 76 - start.x) / dx : Infinity
    const distanceY = dy ? (edge.entity.y + Math.sign(dy) * 25 - start.y) / dy : Infinity
    const distance = Math.min(distanceX, distanceY)
    start = { x: start.x + dx * distance, y: start.y + dy * distance }
  }
  return `translate(${start.x} ${start.y}) rotate(${Math.atan2(dy, dx) * 180 / Math.PI})`
}

export function getSpecializations(document: ProjectFile, nodes: CanvasNode[], diagram?: Diagram) {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const offsets = new Map(diagram?.layout?.junctions.map(({ elementId, x, y }) => [elementId, { x, y }]))
  return document.models.er.entities.flatMap(({ id, specialization }) => {
    const parent = byId.get(id)
    if (!parent || !specialization) return []
    const children = specialization.subtypes.flatMap((id) => {
      const child = byId.get(id)
      return child ? [child] : []
    })
    const offset = offsets.get(id)
    const junction = { x: parent.x + (offset?.x ?? 0), y: parent.y + (offset?.y ?? 75) }
    return [{ id, parent, junction, children, ...specialization }]
  })
}

export function shortName(name: string, max = 18) {
  return name.length > max ? name.slice(0, max - 1) + '…' : name
}

export function getBounds(nodes: Point[], padding = 92) {
  if (!nodes.length) return undefined
  return {
    left: Math.min(...nodes.map((node) => node.x)) - padding,
    right: Math.max(...nodes.map((node) => node.x)) + padding,
    top: Math.min(...nodes.map((node) => node.y)) - padding,
    bottom: Math.max(...nodes.map((node) => node.y)) + padding,
  }
}
