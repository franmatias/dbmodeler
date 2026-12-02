import { layoutChen } from './layout'
import { layoutRelational } from '../relational/layout'
import type { Diagram, ProjectFile } from '../../domain/model/project'
import type { RelationalModel } from '../../domain/model/relational'

self.onmessage = async (event: MessageEvent<
  { project: ProjectFile; diagram: Diagram } | { model: RelationalModel }
>) => {
  try {
    const request = event.data
    const result = 'model' in request ? await layoutRelational(request.model) : await layoutChen(request.project, request.diagram)
    self.postMessage(result)
  } catch {
    self.postMessage(null)
  }
}
