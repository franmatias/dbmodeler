
import type { Attribute, Diagram, ProjectFile } from '../../domain/model/project'
export type Point = { x: number; y: number }
export type CanvasNode = Point & { id: string; name: string; relationship: boolean; double: boolean; attributes: Attribute[] }
type AttributeNode = Point & { item: Attribute; from: Point; ownerId: string; label: string }
type Edge = { key: string; from: Point; to: Point; text: string; label: Point; total: boolean }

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

export function getAttributeNodes(nodes: CanvasNode[]) {
  const visible: AttributeNode[] = []
  function branch(attrs: Attribute[], parent: Point, owner: CanvasNode, depth: number) {
    attrs.forEach((item, index) => {
      const row = Math.floor(index / 3)
      const width = Math.min(3, attrs.length - row * 3)
      const direction = owner.relationship ? 1 : -1
      const x = parent.x + (index % 3 - (width - 1) / 2) * 135
      const y = parent.y + direction * ((depth ? 65 : 97) + row * 62)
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
        total: end.min === 1, text: `${end.role ? shortName(end.role, 12) + ' ' : ''}(${end.min}, ${end.max})` })
    })
  }
  return edges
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
