import { expect, it } from 'vitest'
import { difficultyLabels, examples } from '../../src/domain/model/examples'
import { advancedExample } from '../../src/domain/model/advancedExample'
import { exampleProject, parseProject } from '../../src/domain/model/project'

it('abre cada ejemplo con nuevos identificadores y modelos válidos', () => {
  expect(examples).toHaveLength(11)
  expect(new Set(examples.map(({ difficulty }) => difficulty))).toEqual(new Set(Object.keys(difficultyLabels)))
  for (const project of [exampleProject(), advancedExample(), ...examples.map((example) => example.create())]) {
    expect(project.project.description?.split('\n\n').length).toBeGreaterThanOrEqual(4)
    const saved = parseProject(JSON.stringify(project))
    expect(saved.project.descriptionHtml).toContain('<mark data-annotation=')
    expect(saved.project.descriptionHtml).toContain('background-color:')
  }
  for (const example of examples) {
    const first = parseProject(JSON.stringify(example.create()))
    const second = parseProject(JSON.stringify(example.create()))
    expect(first.project.id).not.toBe(second.project.id)
    expect(first.models.er.entities[0].id).not.toBe(second.models.er.entities[0].id)
    if (!['orders', 'campus'].includes(example.id)) expect(first.models.relational?.tables.length).toBeGreaterThanOrEqual(3)
    if (example.id === 'sales') {
      const fact = first.models.relational?.tables.find(({ name }) => name === 'venta')
      expect(fact?.foreignKeys).toHaveLength(4)
      expect(first.relationalLayout?.positions).toHaveLength(5)
    }
  }
})
