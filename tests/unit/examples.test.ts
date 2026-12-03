import { expect, it } from 'vitest'
import { difficultyLabels, examples } from '../../src/domain/model/examples'
import { advancedExample } from '../../src/domain/model/advancedExample'
import { exampleProject, parseProject } from '../../src/domain/model/project'
import { inspectSql } from '../../src/domain/model/reverseSql'
import { analyzeNormalization } from '../../src/domain/model/normalization'

it('abre cada ejemplo con nuevos identificadores y modelos válidos', () => {
  expect(examples).toHaveLength(20)
  expect(new Set(examples.map(({ difficulty }) => difficulty))).toEqual(new Set(Object.keys(difficultyLabels)))
  for (const project of [exampleProject(), advancedExample(), ...examples.filter(({ kind }) => !kind || kind === 'annotated').map((example) => example.create())]) {
    expect(project.project.description?.split('\n\n').length).toBeGreaterThanOrEqual(4)
    const saved = parseProject(JSON.stringify(project))
    expect(saved.project.descriptionHtml).toContain('<mark data-annotation=')
    expect(saved.project.descriptionHtml).toContain('background-color:')
  }
  for (const example of examples) {
    const first = parseProject(JSON.stringify(example.create()))
    const second = parseProject(JSON.stringify(example.create()))
    expect(first.project.id).not.toBe(second.project.id)
    if (example.kind && example.kind !== 'model') {
      expect(first.project.exerciseKind).toBe(example.kind)
      expect(first.project.description?.split('\n\n')).toHaveLength(4)
      expect(first.models.er.entities).toEqual([])
      expect(first.models.relational).toBeUndefined()
      if (example.kind === 'reverse') {
        expect(inspectSql(first.project.reverseSql ?? '').errors).toEqual([])
      } else if (example.kind === 'normalization') {
        expect(analyzeNormalization(first.normalization!).keys.length).toBeGreaterThan(0)
      } else if (example.kind === 'statement') expect(first.project.descriptionHtml).toBeUndefined()
      continue
    }
    expect(first.models.er.entities[0].id).not.toBe(second.models.er.entities[0].id)
    if (!['orders', 'campus'].includes(example.id)) expect(first.models.relational?.tables.length).toBeGreaterThanOrEqual(2)
    if (example.id === 'sales') {
      const fact = first.models.relational?.tables.find(({ name }) => name === 'venta')
      expect(fact?.foreignKeys).toHaveLength(4)
      expect(first.relationalLayout?.positions).toHaveLength(5)
    }
  }
})
