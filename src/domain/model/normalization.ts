export type NormalizationExercise = { relation: string; attributes: string; dependencies: string; atomic: boolean | null; description?: string }
export const MAX_NORMALIZATION_ATTRIBUTES = 14
type Dependency = { left: number; right: number }
const split = (value: string) => value.split(',').map((part) => part.trim())

function closure(seed: number, dependencies: Dependency[]) {
  let result = seed
  for (;;) {
    let next = result
    for (const { left, right } of dependencies) if ((next & left) === left) next |= right
    if (next === result) return result
    result = next
  }
}

function size(mask: number) {
  let count = 0
  while (mask) { mask &= mask - 1; count++ }
  return count
}

function cover(dependencies: Dependency[], bits: number[]) {
  const result = dependencies.flatMap(({ left, right }) => bits
    .filter((bit) => (right & bit) && !(left & bit)).map((bit) => ({ left, right: bit })))
  for (const item of result) for (const bit of bits) {
    if ((item.left & bit) && (closure(item.left ^ bit, result) & item.right)) item.left ^= bit
  }
  for (let index = result.length - 1; index >= 0; index--) {
    const item = result[index]
    if (closure(item.left, result.filter((_, offset) => offset !== index)) & item.right) result.splice(index, 1)
  }
  return result
}

export function analyzeNormalization(exercise: NormalizationExercise) {
  const names = split(exercise.attributes)
  if (!exercise.attributes.trim()) throw new Error('Introduce al menos un atributo.')
  if (names.some((name) => !name || name === '∅' || name.includes('→') || name.includes('->'))) throw new Error('Separa los nombres de atributo con comas y evita nombres vacíos o que contengan flechas.')
  if (names.length > MAX_NORMALIZATION_ATTRIBUTES) throw new Error(`El análisis admite hasta ${MAX_NORMALIZATION_ATTRIBUTES} atributos por relación.`)
  if (new Set(names).size !== names.length) throw new Error('Los nombres de atributo deben ser distintos.')
  const bits = names.map((_, index) => 1 << index)
  const full = (1 << names.length) - 1
  const bitByName = new Map(names.map((name, index) => [name, bits[index]]))
  const labels = (mask: number) => names.filter((_, index) => mask & bits[index])
  function mask(value: string) {
    if (value.trim() === '∅' || !value.trim()) return 0
    return split(value).reduce((result, name) => {
      const bit = bitByName.get(name)
      if (!bit) throw new Error(`El atributo «${name || '(vacío)'}» no está en la relación.`)
      return result | bit
    }, 0)
  }

  const lines = exercise.dependencies.split(/\r?\n/)
  const dependencies: Dependency[] = []
  for (const [index, raw] of lines.entries()) {
    if (!raw.trim()) continue
    if (dependencies.length >= 100) throw new Error('El análisis admite hasta 100 dependencias declaradas.')
    try {
      const parts = raw.split(/->|→/)
      if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) throw new Error('Usa el formato A, B → C, D. Para un determinante vacío, escribe ∅.')
      const left = mask(parts[0])
      const right = mask(parts[1])
      if (!right) throw new Error('La parte derecha debe contener algún atributo.')
      dependencies.push({ left, right })
    } catch (reason) { throw new Error(`Línea ${index + 1} de dependencias. ${(reason as Error).message}`) }
  }

  const minimal = cover(dependencies, bits)
  const closureCache = new Map<number, number>()
  function closed(seed: number) {
    let result = closureCache.get(seed)
    if (result === undefined) { result = closure(seed, minimal); closureCache.set(seed, result) }
    return result
  }
  const right = minimal.reduce((mask, fd) => mask | fd.right, 0)
  const required = full & ~right
  const keys: number[] = []
  const candidates = Array.from({ length: full + 1 }, (_, index) => index)
    .filter((candidate) => (candidate & required) === required)
    .sort((a, b) => size(a) - size(b) || a - b)
  for (const candidate of candidates) {
    if (keys.some((key) => (candidate & key) === key)) continue
    if (closed(candidate) === full) keys.push(candidate)
  }
  const prime = keys.reduce((mask, key) => mask | key, 0)
  const partial = new Map<number, number>()
  for (const key of keys) for (const bit of bits) {
    if (!(key & bit)) continue
    const determinant = key ^ bit
    const nonPrime = closed(determinant) & ~prime
    if (nonPrime) partial.set(determinant, nonPrime)
  }
  const bcnf = minimal.filter(({ left }) => closed(left) !== full)
  const third = bcnf.filter(({ right }) => !(right & prime))
  const groups = new Map<number, number>()
  for (const { left, right } of minimal) groups.set(left, (groups.get(left) ?? left) | right)
  const composed = [...new Set(groups.values())]
  const decomposition = composed.filter((group) => !composed.some((other) => group !== other && (group & other) === group))
  if (!decomposition.some((group) => keys.some((key) => (group & key) === key))) decomposition.push(keys[0])
  const dependency = ({ left, right }: Dependency) => ({ left: labels(left), right: labels(right) })
  return {
    keys: keys.map(labels), prime: labels(prime), minimal: minimal.map(dependency),
    second: [...partial].map(([left, right]) => dependency({ left, right })),
    third: third.map(dependency), bcnf: bcnf.map(dependency), decomposition: decomposition.map(labels),
    closureFor: (value: string) => labels(closed(mask(value))),
  }
}
