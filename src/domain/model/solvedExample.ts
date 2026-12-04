import { placeNodes } from '../layout'
import { build, key, link, node, type AttributeSpec, type LinkSpec } from './exampleBuilder'
import type { GalleryExample } from './examples'
import { highlightExampleStatement } from './problemAnnotations'

type TableSpec = { name: string; attributes: AttributeSpec[]; weak?: boolean }
type Illustration = { src: string; caption: string }
export type Case = Omit<GalleryExample, 'kind' | 'create'> & {
  statement: string[]
  tables: TableSpec[]
  links: LinkSpec[]
  illustration?: Illustration
}
export const integer = (name: string): AttributeSpec => ({ name, dataType: 'integer' })
export const stamp = (name: string): AttributeSpec => ({ name, dataType: 'datetime' })
export const opt = (attribute: AttributeSpec): AttributeSpec => ({ ...attribute, isOptional: true })
export const record = (name: string, ...attributes: AttributeSpec[]): TableSpec => ({ name, attributes: [key('id'), ...attributes] })
export const dependent = (name: string, discriminator: string, ...attributes: AttributeSpec[]): TableSpec =>
  ({ name, weak: true, attributes: [key(discriminator), ...attributes] })
export const many = (name: string, parent: string, child: string, optional = false): LinkSpec =>
  link(name, parent, child, 'N', 1, { bMin: optional ? 0 : 1 })
export const junction = (name: string, a: string, b: string, ...attributes: AttributeSpec[]): LinkSpec =>
  link(name, a, b, 'N', 'N', { bMin: 0, attributes })

function escapeMarkup(label: string) {
  return label.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function illustrationHtml({ src, caption }: Illustration) {
  const alt = escapeMarkup(caption)
  return `<img src="${escapeMarkup(src)}" alt="${alt}"><p><em>${alt}</em></p>`
}

const decimalScales = new Map([
  ['latitud', 6], ['longitud', 6], ['peso exacto', 4], ['dosis por kg', 4], ['dosis administrada', 4],
  ['tipo de cambio', 8], ['coeficiente', 6], ['coeficiente aplicado', 6], ['peso contado', 6], ['proporción', 6],
])

export function solved({ statement, tables, links, illustration, ...entry }: Case): GalleryExample {
  return { ...entry, create() {
    const positions = placeNodes(tables.map(({ name }) => ({ id: name, width: 460, height: 330 })), [], 'compact')
    const project = build(entry.name, statement.join('\n\n'), tables.map((table, index) =>
      node(table.name, positions[index].x + 240, positions[index].y + 190, table.attributes, table.weak)), links)
    const { entities, relationships } = project.models.er
    const nodes = project.diagrams[0].nodes
    const occupied = nodes.slice(0, entities.length)
    for (const point of nodes.slice(entities.length)) {
      const { y } = point
      let step = 0
      while (occupied.some((other) => Math.abs(other.x - point.x) < 225 && Math.abs(other.y - point.y) < 95)) {
        step++
        point.y = y + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 112
      }
      occupied.push(point)
    }

    const precision = new Map([...entities, ...relationships].flatMap(({ attributes }) =>
      attributes.map(({ id, name }) => [id, decimalScales.get(name)] as const)))
    for (const table of project.models.relational?.tables ?? []) for (const column of table.columns) {
      const scale = precision.get(column.origin ?? '')
      if (column.type.kind === 'decimal' && scale !== undefined) column.type = { kind: 'decimal', precision: 16, scale }
    }

    highlightExampleStatement(project, {
      entity: entities.filter(({ weak }) => !weak).map(({ name }) => name), weak: entities.filter(({ weak }) => weak).map(({ name }) => name),
      relationship: relationships.map(({ name }) => name),
      attribute: [...entities, ...relationships].flatMap(({ attributes }) => attributes.map(({ name }) => name)).filter((name) => name !== 'id'),
      rule: ['una sola vez', 'cero o más', 'uno o varios', 'al menos', 'no se solapan', 'único'],
    })
    if (illustration) project.project.descriptionHtml = (project.project.descriptionHtml ?? '') + illustrationHtml(illustration)
    return project
  } }
}
