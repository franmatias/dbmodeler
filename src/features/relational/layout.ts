import ELK, { type ElkExtendedEdge, type ElkNode } from 'elkjs/lib/elk.bundled.js'
import type { RelationalModel } from '../../domain/model/relational'
import { HEADER, ROW, WIDTH } from './geometry'

export async function layoutRelational(model: RelationalModel) {
  const children: ElkNode[] = model.tables.map((table) => ({
    id: table.id, width: WIDTH, height: HEADER + ROW * Math.max(table.columns.length, 1),
    layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
    ports: table.columns.flatMap(({ id }, index) => {
      const y = HEADER + ROW * (index + .5)
      return [
        { id: 'in:' + id, x: 0, y, width: 0, height: 0, layoutOptions: { 'elk.port.side': 'WEST' } },
        { id: 'out:' + id, x: WIDTH, y, width: 0, height: 0, layoutOptions: { 'elk.port.side': 'EAST' } },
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
    width: graph.width ?? 0, height: graph.height ?? 0,
    tables: (graph.children ?? []).map(({ id, x, y, width, height }) => ({ id, x: x ?? 0, y: y ?? 0, width: width ?? WIDTH, height: height ?? HEADER + ROW })),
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
