import { expect, it } from 'vitest'
import { advancedExample } from '../../src/domain/model/advancedExample'
import { parseProject } from '../../src/domain/model/project'
import { layoutChen } from '../../src/features/er/layout'

it('organiza todos los símbolos Chen y abre de nuevo el resultado', async () => {
  const project = advancedExample()
  const view = project.diagrams[0]
  const result = await layoutChen(project, view)
  const { entities, relationships } = project.models.er
  expect(result.positions).toHaveLength(entities.length + relationships.length + view.notes!.length)
  expect(result.layout.junctions).toHaveLength(2)
  expect(result.attributeOffsets.length).toBeGreaterThan(20)
  for (const relationship of relationships) {
    const legs = result.layout.routes.filter(({ key }) => key.startsWith(`r:${relationship.id}:`))
    expect(legs).toHaveLength(2)
    if (relationship.exactConstraints || relationship.ends.every(({ role }) => role)) {
      expect(legs.every(({ label }) => label)).toBe(true)
    }
    expect(legs[0].points).not.toEqual(legs[1].points)
  }
  const notes = new Set(view.notes!.map(({ id }) => id))
  view.nodes = result.positions.filter(({ elementId }) => !notes.has(elementId))
  view.layout = result.layout
  view.attributeOffsets = result.attributeOffsets
  expect(parseProject(JSON.stringify(project)).diagrams[0].layout).toEqual(result.layout)
})
