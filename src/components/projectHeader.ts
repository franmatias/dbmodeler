import type { InjectionKey, ShallowRef } from 'vue'
import type { DiagramAppearance } from '../domain/model/project'

export type HeaderDiagramSettings = {
  appearance?: DiagramAppearance
  apply: (appearance?: DiagramAppearance) => void
}
export const diagramSettingsKey: InjectionKey<ShallowRef<HeaderDiagramSettings | undefined>> = Symbol('project diagram settings')
