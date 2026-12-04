import { expect, it } from 'vitest'
import type { AnalysisNotes } from '../../src/domain/model/analysisNotes'
import { addAnalysisNotesToEr, transferKey } from '../../src/domain/model/problemAnalysis'
import { createProject, parseProject } from '../../src/domain/model/project'

it('traslada las notas por etapas con cardinalidades y jerarquías sin duplicarlas', () => {
  const project = createProject('Inventario')
  const notes: AnalysisNotes = {
    entities: [{ id: 'm', name: 'Material', attributes: ['nombre'] }, { id: 'p', name: 'Pieza', weak: true, attributes: ['código'] }],
    relationships: [{ id: 'r', name: 'Contiene', ends: [
      { entityId: 'm', min: 2, max: 8 }, { entityId: 'p', min: 1, max: 1 },
    ] }],
    hierarchies: [{ id: 'h', parent: 'm', children: ['p'], kind: 'overlapping', total: true }],
  }
  project.project.analysisNotes = notes
  const first = addAnalysisNotesToEr(project, notes, new Set([transferKey.entity('m'), transferKey.relationship('r')]))
  expect(first).toMatchObject({ entities: 1, relationships: 0, skipped: 1 })
  const rest = new Set([transferKey.entity('p'), transferKey.attribute('p', 'código'),
    transferKey.relationship('r'), transferKey.hierarchy('h')])
  const result = addAnalysisNotesToEr(project, notes, rest)
  expect(result).toEqual({ entities: 1, attributes: 1, relationships: 1, hierarchies: 1, skipped: 0 })
  const model = parseProject(JSON.stringify(project)).models.er
  expect(model.entities[0].specialization).toEqual({ kind: 'overlapping', total: true, subtypes: [model.entities[1].id] })
  expect(model.entities[1]).toMatchObject({ weak: true, attributes: [{ name: 'código' }] })
  expect(model.relationships[0]).toMatchObject({ exactConstraints: true, ends: [{ min: 2, max: 8 }, { min: 1, max: 1 }] })
  expect(addAnalysisNotesToEr(project, notes, rest)).toEqual({ entities: 0, attributes: 0, relationships: 0, hierarchies: 0, skipped: 0 })
})
