export const algorithms = ['layered', 'pipeline', 'snowflake', 'compact'] as const
export type LayoutAlgorithm = typeof algorithms[number]
export type Point = { x: number; y: number }
export type Box = Point & { width: number; height: number }

type Node = { id: string; width: number; height: number }
type Link = { source: string; target: string }
type Placed = Node & Point
const gap = 48

function pack(nodes: Node[]): Placed[] {
  const columns = Math.max(1, Math.ceil(Math.sqrt(nodes.length)))
  let y = 0
  const width = Math.max(0, ...nodes.map((node) => node.width))
  const result: Placed[] = []
  for (let index = 0; index < nodes.length; index += columns) {
    const row = nodes.slice(index, index + columns)
    row.forEach((node, slot) => result.push({ ...node, x: (width + gap) * slot, y }))
    y += Math.max(...row.map((node) => node.height)) + gap
  }
  return result
}

function stages(nodes: Node[], next: Map<string, Set<string>>) {
  const index = new Map<string, number>()
  const low = new Map<string, number>()
  const stack: string[] = []
  const inStack = new Set<string>()
  const components: string[][] = []
  const groupOf = new Map<string, number>()
  function visit(id: string) {
    const position = index.size
    index.set(id, position)
    low.set(id, position)
    stack.push(id)
    inStack.add(id)
    for (const neighbor of next.get(id)!) {
      if (!index.has(neighbor)) {
        visit(neighbor)
        low.set(id, Math.min(low.get(id)!, low.get(neighbor)!))
      } else if (inStack.has(neighbor)) low.set(id, Math.min(low.get(id)!, index.get(neighbor)!))
    }
    if (low.get(id) !== position) return
    const component: string[] = []
    let node: string
    do {
      node = stack.pop()!
      inStack.delete(node)
      groupOf.set(node, components.length)
      component.push(node)
    } while (node !== id)
    components.push(component)
  }
  for (const { id } of nodes) if (!index.has(id)) visit(id)
  const ranks = new Array<number>(components.length).fill(0)
  // Tarjan emits the components in reverse topological order.
  for (let group = components.length - 1; group >= 0; group--) {
    for (const id of components[group]) for (const neighbor of next.get(id)!) {
      const target = groupOf.get(neighbor)!
      if (target !== group) ranks[target] = Math.max(ranks[target], ranks[group] + 1)
    }
  }
  const columns: Node[][] = []
  for (const node of nodes) (columns[ranks[groupOf.get(node.id)!]] ??= []).push(node)
  let x = 0
  return columns.flatMap((column) => {
    let y = 0
    const result = column.map((node) => {
      const placed = { ...node, x, y }
      y += node.height + gap
      return placed
    })
    x += Math.max(...column.map((node) => node.width)) + gap * 2
    return result
  })
}

function radial(nodes: Node[], neighbors: Map<string, Set<string>>) {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const unplaced = new Set([...byId.keys()].sort((a, b) => neighbors.get(b)!.size - neighbors.get(a)!.size))
  const components: { id: string; width: number; height: number; nodes: Placed[] }[] = []
  while (unplaced.size) {
    const root = unplaced.values().next().value!
    const rings = [[root]]
    unplaced.delete(root)
    for (let level = 0; level < rings.length; level++) {
      const next = rings[level].flatMap((id) => [...neighbors.get(id)!].filter((neighbor) => unplaced.delete(neighbor)))
      if (next.length) rings.push(next)
    }
    const pitch = Math.max(...rings.flat().map((id) => Math.hypot(byId.get(id)!.width, byId.get(id)!.height))) + gap
    let radius = 0
    const positioned = rings.flatMap((ring, level) => {
      if (level) radius = Math.max(radius + pitch, ring.length > 1 ? pitch / (2 * Math.sin(Math.PI / ring.length)) : 0)
      return ring.map((id, index) => {
        const node = byId.get(id)!
        const angle = -Math.PI / 2 + index * 2 * Math.PI / ring.length
        return { ...node, x: Math.cos(angle) * radius - node.width / 2, y: Math.sin(angle) * radius - node.height / 2 }
      })
    })
    const bounds = diagramBounds(positioned)
    components.push({ id: root, width: bounds.width, height: bounds.height,
      nodes: positioned.map((node) => ({ ...node, x: node.x - bounds.x, y: node.y - bounds.y })) })
  }
  const offsets = new Map(pack(components).map((component) => [component.id, component]))
  return components.flatMap((component) => component.nodes.map((node) => ({
    ...node, x: node.x + offsets.get(component.id)!.x, y: node.y + offsets.get(component.id)!.y,
  })))
}

export function placeNodes(nodes: Node[], links: Link[], algorithm: Exclude<LayoutAlgorithm, 'layered'>) {
  if (algorithm === 'compact') return pack(nodes)
  const next = new Map(nodes.map(({ id }) => [id, new Set<string>()]))
  for (const { source, target } of links) {
    if (!next.has(source) || !next.has(target) || source === target) continue
    next.get(source)!.add(target)
    if (algorithm === 'snowflake') next.get(target)!.add(source)
  }
  return algorithm === 'pipeline' ? stages(nodes, next) : radial(nodes, next)
}

export function diagramBounds(items: Box[], padding = 0): Box {
  if (!items.length) return { x: 0, y: 0, width: 1, height: 1 }
  const x = Math.min(...items.map((item) => item.x)) - padding
  const y = Math.min(...items.map((item) => item.y)) - padding
  return { x, y, width: Math.max(...items.map((item) => item.x + item.width)) - x + padding,
    height: Math.max(...items.map((item) => item.y + item.height)) - y + padding }
}
