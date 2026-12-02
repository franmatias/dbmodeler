import { layoutChen } from './layout'
import type { Diagram, ProjectFile } from '../../domain/model/project'

self.onmessage = async (event: MessageEvent<{ project: ProjectFile; diagram: Diagram }>) => {
  try {
    const result = await layoutChen(event.data.project, event.data.diagram)
    self.postMessage(result)
  } catch {
    self.postMessage(null)
  }
}
