import { placeNodes } from '../../domain/layout'
import type { Diagram, ProjectFile } from '../../domain/model/project'
import type { layoutChen } from '../er/layout'

type Arrangement = Awaited<ReturnType<typeof layoutChen>>

export async function makeReverseDiagram(project: ProjectFile, er: ProjectFile['models']['er']): Promise<Diagram> {
  const { id, name, appearance } = project.diagrams[0]
  const diagram: Diagram = { id, name, model: 'er', appearance, viewport: { x: 0, y: 0, zoom: 1 }, nodes: [], edges: [] }
  const elements = [...er.entities, ...er.relationships]
  const symbolCount = elements.reduce((count, item) => count + item.attributes.length, elements.length)
  if (symbolCount <= 2500) {
    try {
      const arrangement = await new Promise<Arrangement | null>((resolve, reject) => {
        const worker = new Worker(new URL('../er/layout.worker.ts', import.meta.url), { type: 'module' })
        function finish(value: Arrangement | null) {
          window.clearTimeout(timeout)
          worker.terminate()
          resolve(value)
        }
        const timeout = window.setTimeout(() => finish(null), 8000)
        worker.onmessage = (event: MessageEvent<Arrangement | null>) => finish(event.data)
        worker.onerror = () => finish(null)
        worker.onmessageerror = () => finish(null)
        try { worker.postMessage({ project: { ...project, models: { er }, diagrams: [diagram] }, diagram }) }
        catch (error) {
          window.clearTimeout(timeout)
          worker.terminate()
          reject(error)
        }
      })
      if (arrangement) return { ...diagram, nodes: arrangement.positions, attributeOffsets: arrangement.attributeOffsets, layout: arrangement.layout }
    } catch { /* Compact placement also runs when background layout is unavailable. */ }
  }
  diagram.nodes = placeNodes(elements.map(({ id }) => ({ id, width: 410, height: 310 })), [], 'compact')
    .map(({ id: elementId, x, y, width, height }) => ({ elementId, x: x + width / 2, y: y + height / 2 }))
  return diagram
}
