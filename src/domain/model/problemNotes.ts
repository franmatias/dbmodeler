export const problemNoteCategories = {
  entities: 'Entidades',
  attributes: 'Atributos',
  relationships: 'Relaciones',
  hierarchies: 'Jerarquías',
  rules: 'Reglas y cardinalidades',
  questions: 'Dudas y observaciones',
} as const

export type ProblemNoteCategory = keyof typeof problemNoteCategories
export const MAX_PROBLEM_NOTES = 100
export const MAX_PROBLEM_NOTE_LENGTH = 250
