import { layoutChen } from './layout'
import { layoutRelational } from '../relational/layout'
import type { Diagram, ProjectFile } from '../../domain/model/project'
import type { RelationalModel } from '../../domain/model/relational'
import type { LayoutAlgorithm } from '../../domain/layout'

self.onmessage = async (event: MessageEvent<
  ({ project: ProjectFile; diagram: Diagram } | { model: RelationalModel; compact?: boolean }) & { algorithm?: LayoutAlgorithm }
>) => {
  try {
    const request = event.data
    const result = 'model' in request ? await layoutRelational(request.model, request.algorithm, request.compact)
      : await layoutChen(request.project, request.diagram, request.algorithm)
    self.postMessage(result)
  } catch {
    self.postMessage(null)
  }
}
