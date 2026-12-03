import ELK, { type ElkExtendedEdge, type ElkNode } from 'elkjs/lib/elk.bundled.js'
import type { Attribute, Diagram, ProjectFile } from '../../domain/model/project'
import { diagramBounds, placeNodes, type LayoutAlgorithm } from '../../domain/layout'
import { cardinalityLabel, displaysExactCardinalities, type Point } from './diagram'

export async function layoutChen(project: ProjectFile, diagram: Diagram, algorithm: LayoutAlgorithm = 'layered') {
  const { entities, relationships } = project.models.er
  const children: ElkNode[] = []
  const edges: ElkExtendedEdge[] = []
  const anchors = new Map<string, { elementId: string; parent?: string; junction?: boolean }>()
  const addNode = (id: string, elementId: string, width: number, height: number, parent?: string, junction?: boolean) => {
    children.push({ id, width, height })
    anchors.set(id, { elementId, parent, junction })
  }
  const addEdge = (id: string, source: string, target: string, text?: string) => edges.push({
    id, sources: [source], targets: [target],
    labels: text ? [{ text, width: text.length * 7.5 + 6, height: 17 }] : undefined,
  })

  function addAttributes(items: Attribute[], parent: string) {
    for (const item of items) {
      const id = 'a:' + item.id
      addNode(id, item.id, 126, 40, parent)
      addEdge(id, parent, id)
      if (item.kind === 'composite') addAttributes(item.children ?? [], id)
    }
  }

  for (const entity of entities) {
    const node = 'e:' + entity.id
    addNode(node, entity.id, 152, 50)
    addAttributes(entity.attributes, node)
    if (entity.specialization) {
      const junction = 'j:' + entity.id
      addNode(junction, entity.id, 26, 26, node, true)
      addEdge(junction, node, junction)
      for (const child of entity.specialization.subtypes) {
        addEdge(`j:${JSON.stringify([entity.id, child])}`, junction, 'e:' + child)
      }
    }
  }
  for (const relationship of relationships) {
    const node = 'r:' + relationship.id
    addNode(node, relationship.id, 170, 84)
    addAttributes(relationship.attributes, node)
    const reflexive = relationship.ends[0].entityId === relationship.ends[1].entityId
    relationship.ends.forEach((end, index) => {
      const entity = 'e:' + end.entityId
      const [source, target] = index && !reflexive ? [node, entity] : [entity, node]
      addEdge(`r:${relationship.id}:${index}`, source, target, cardinalityLabel(end, displaysExactCardinalities(relationship)))
    })
  }
  for (const note of diagram.notes ?? []) addNode('n:' + note.id, note.id, 220, 110)

  const arranged = algorithm !== 'layered' ? placeNodes(
    children.map(({ id, width, height }) => ({ id, width: width ?? 0, height: height ?? 0 })),
    edges.map(({ sources, targets }) => ({ source: sources[0], target: targets[0] })), algorithm,
  ) : undefined
  const graph = arranged ? { ...diagramBounds(arranged), children: arranged as ElkNode[], edges: [] }
    : await new ELK().layout<ElkNode>({
    id: 'chen',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '32',
      'elk.spacing.componentComponent': '55',
      'elk.layered.spacing.nodeNodeBetweenLayers': '48',
      'elk.layered.spacing.edgeNodeBetweenLayers': '18',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
    },
    children, edges,
  })

  const ratio = Math.min(1, 96000 / Math.max(1, graph.width ?? 0, graph.height ?? 0))
  const point = ({ x, y }: Point) => ({ x: Math.round(x * ratio * 10) / 10, y: Math.round(y * ratio * 10) / 10 })
  const placed = new Map(graph.children?.map((node) => [node.id, point({
    x: (node.x ?? 0) + (node.width ?? 0) / 2, y: (node.y ?? 0) + (node.height ?? 0) / 2,
  })]))
  const positions: Diagram['nodes'] = []
  const attributeOffsets: NonNullable<Diagram['attributeOffsets']> = []
  const junctions: NonNullable<Diagram['layout']>['junctions'] = []
  for (const [id, anchor] of anchors) {
    const position = placed.get(id)
    if (!position) continue
    const parent = anchor.parent && placed.get(anchor.parent)
    if (parent) {
      const offset = { elementId: anchor.elementId, x: position.x - parent.x, y: position.y - parent.y }
      if (anchor.junction) junctions.push(offset)
      else attributeOffsets.push(offset)
    } else positions.push({ elementId: anchor.elementId, ...position })
  }
  const routes = (graph.edges ?? []).flatMap((edge) => {
    const section = edge.sections?.[0]
    if (!section) return []
    const label = edge.labels?.[0]
    return [{
      key: edge.id,
      points: [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map(point),
      label: label?.x !== undefined && label.y !== undefined ? point({
        x: label.x + (label.width ?? 0) / 2, y: label.y + (label.height ?? 0) / 2,
      }) : undefined,
    }]
  })
  return { positions, attributeOffsets, layout: { junctions, routes } }
}
