import { expect, it } from 'vitest'
import { analyzeNormalization } from '../../src/domain/model/normalization'

it('encuentra dependencias parciales y propone una síntesis que conserva una clave', () => {
  const analysis = analyzeNormalization({
    relation: 'Matrícula', attributes: 'Alumno, Curso, Nombre, Aula, Edificio, Nota', atomic: true,
    dependencies: 'Alumno → Nombre\nCurso → Aula\nAula → Edificio\nAlumno, Curso → Nota\nCurso → Edificio',
  })
  expect(analysis.keys).toEqual([['Alumno', 'Curso']])
  expect(analysis.second).toContainEqual({ left: ['Curso'], right: ['Aula', 'Edificio'] })
  expect(analysis.minimal).not.toContainEqual({ left: ['Curso'], right: ['Edificio'] })
  expect(analysis.decomposition).toContainEqual(['Alumno', 'Curso', 'Nota'])
  expect(analysis.closureFor('Curso')).toEqual(['Curso', 'Aula', 'Edificio'])
})

it('distingue 3FN y BCNF cuando el dependiente de una infracción es primo', () => {
  const analysis = analyzeNormalization({ relation: 'R', attributes: 'A,B,C', dependencies: 'A,B → C\nC → B', atomic: null })
  expect(analysis.keys).toEqual([['A', 'B'], ['A', 'C']])
  expect(analysis.third).toEqual([])
  expect(analysis.bcnf).toEqual([{ left: ['C'], right: ['B'] }])
})

it('rechaza dependencias con atributos desconocidos e identifica su línea', () => {
  expect(() => analyzeNormalization({ relation: 'R', attributes: 'A,B', dependencies: 'A → B\nA → C', atomic: true }))
    .toThrow('Línea 2')
})
