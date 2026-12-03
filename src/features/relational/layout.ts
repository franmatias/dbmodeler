import ELK, { type ElkExtendedEdge, type ElkNode } from 'elkjs/lib/elk.bundled.js'
import type { RelationalModel } from '../../domain/model/relational'
import { diagramBounds, placeNodes, type LayoutAlgorithm } from '../../domain/layout'
import { routeTableLink, tableGeometry } from './geometry'

export async function layoutRelational(model: RelationalModel, algorithm: LayoutAlgorithm = 'layered', compact = false) {
  const { header, row, width: tableWidth } = tableGeometry(compact)
  const children: ElkNode[] = model.tables.map((table) => ({
    id: table.id, width: tableWidth, height: header + row * Math.max(table.columns.length, 1),
    layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
    ports: table.columns.flatMap(({ id }, index) => {
      const y = header + row * (index + .5)
      return [
        { id: 'in:' + id, x: 0, y, width: 0, height: 0, layoutOptions: { 'elk.port.side': 'WEST' } },
        { id: 'out:' + id, x: tableWidth, y, width: 0, height: 0, layoutOptions: { 'elk.port.side': 'EAST' } },
      ]
    }),
  }))
  const references = new Map<string, { foreignKey: string; from: string; to: string; sourceTable: string; targetTable: string }>()
  const edges: ElkExtendedEdge[] = model.tables.flatMap((table) => table.foreignKeys.flatMap((key) =>
    key.columns.map((from, index) => {
      const to = key.refColumns[index]
      const id = `fk:${key.id}:${index}`
      references.set(id, { foreignKey: key.id, from, to, sourceTable: table.id, targetTable: key.refTable })
      return { id, sources: ['out:' + from], targets: ['in:' + to] }
    })))
  if (algorithm !== 'layered') {
    const tables = placeNodes(children.map(({ id, width, height }) => ({ id, width: width ?? tableWidth, height: height ?? header + row })),
      [...references.values()].map(({ sourceTable, targetTable }) => ({ source: targetTable, target: sourceTable })), algorithm)
    const byId = new Map(tables.map((table) => [table.id, table]))
    const columns = new Map(model.tables.flatMap((table) => table.columns.map((column, index) => [column.id, index])))
    const bounds = diagramBounds(tables)
    const links = [...references.entries()].map(([id, link], index) => ({
      id, ...link, path: routeTableLink(byId.get(link.sourceTable)!, byId.get(link.targetTable)!, columns.get(link.from)!, columns.get(link.to)!,
        link.sourceTable === link.targetTable, index, compact),
    }))
    return { width: bounds.width, height: bounds.height, tables, links, compact }
  }
  const graph = await new ELK().layout<ElkNode>({
    id: 'relational',
    layoutOptions: {
      'elk.algorithm': 'layered', 'elk.direction': 'RIGHT', 'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '35', 'elk.spacing.componentComponent': '40',
      'elk.layered.spacing.nodeNodeBetweenLayers': '100',
    },
    children, edges,
  })
  return {
    width: graph.width ?? 0, height: graph.height ?? 0, compact,
    tables: (graph.children ?? []).map(({ id, x, y, width, height }) => ({ id, x: x ?? 0, y: y ?? 0, width: width ?? tableWidth, height: height ?? header + row })),
    links: (graph.edges ?? []).flatMap((edge) => {
      const reference = references.get(edge.id)
      if (!reference) return []
      return (edge.sections ?? []).map((section) => ({ id: section.id, ...reference,
        path: 'M ' + [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map(({ x, y }) => `${x} ${y}`).join(' L '),
      }))
    }),
  }
}

export type RelationalLayout = Awaited<ReturnType<typeof layoutRelational>>
