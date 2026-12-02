
import type { Attribute, Diagram, ProjectFile } from '../../domain/model/project'
export type Point = { x: number; y: number }
export type CanvasNode = Point & { id: string; name: string; relationship: boolean; double: boolean; attributes: Attribute[] }
type AttributeNode = Point & { item: Attribute; from: Point; ownerId: string; label: string }
type Edge = { key: string; from: Point; to: Point; text: string; label: Point }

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
      const node = { item, ownerId: owner.id, from: parent, x, y, label: shortName(item.name, 16) }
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
      edges.push({ key: `${relationship.id}-${index}`, from, to, label,
        text: `${end.role ? shortName(end.role, 12) + ' ' : ''}(${end.min}, ${end.max})` })
    })
  }
  return edges
}

export function getSpecializations(document: ProjectFile, nodes: CanvasNode[]) {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  return document.models.er.entities.flatMap(({ id, specialization }) => {
    const parent = byId.get(id)
    if (!parent || !specialization) return []
    const children = specialization.subtypes.flatMap((id) => {
      const child = byId.get(id)
      return child ? [child] : []
    })
    const junction = { x: parent.x, y: parent.y + 75 }
    return [{ id, parent, junction, children, ...specialization }]
  })
}

export function shortName(name: string, max = 18) {
  return name.length > max ? name.slice(0, max - 1) + '…' : name
}

export function organizeDiagram(document: ProjectFile): Record<string, Point> {
  const { entities, relationships } = document.models.er
  const byId = new Map(entities.map((entity) => [entity.id, entity]))
  const ranks = new Map<string, number>()
  function rank(id: string, depth: number) {
    if ((ranks.get(id) ?? -1) >= depth) return
    ranks.set(id, depth)
    for (const child of byId.get(id)?.specialization?.subtypes ?? []) rank(child, depth + 1)
  }
  const children = new Set(entities.flatMap((entity) => entity.specialization?.subtypes ?? []))
  for (const entity of entities) {
    if (!children.has(entity.id)) rank(entity.id, 0)
  }
  const columns = Math.max(2, Math.ceil(Math.sqrt(entities.length)))
  const layers = new Map<number, string[]>()
  for (const [id, depth] of ranks) {
    const layer = layers.get(depth) ?? []
    layer.push(id)
    layers.set(depth, layer)
  }
  const positions = new Map<string, Point>()
  let row = 0
  for (const [, layer] of [...layers].sort(([a], [b]) => a - b)) {
    layer.forEach((id, index) => {
      positions.set(id, { x: 200 + (index % columns) * 470, y: 240 + (row + Math.floor(index / columns)) * 365 })
    })
    row += Math.ceil(layer.length / columns)
  }

  // Keep the relationship close to its participants and clear of other symbols.
  const occupied = [...positions.values()]
  for (const { id, ends } of relationships) {
    const a = positions.get(ends[0].entityId)
    const b = positions.get(ends[1].entityId)
    if (!a || !b) continue
    const center = { x: (a.x + b.x) / 2 + (a === b ? 230 : 0), y: (a.y + b.y) / 2 }
    const horizontal = Math.abs(b.x - a.x) < Math.abs(b.y - a.y)
    let point = center
    let index = 0
    while (occupied.some(({ x, y }) => Math.abs(x - point.x) < 185 && Math.abs(y - point.y) < 100)) {
      index++
      const offset = Math.ceil(index / 2) * (horizontal ? 195 : 115) * (index % 2 ? 1 : -1)
      point = { x: center.x + (horizontal ? offset : 0), y: center.y + (horizontal ? 0 : offset) }
    }
    positions.set(id, point)
    occupied.push(point)
  }
  return Object.fromEntries(positions)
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
