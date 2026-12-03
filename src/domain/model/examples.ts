import { convertEr } from './convert'
import { createAttribute, createProject, newId, type Attribute, type Entity, type ProjectFile, type Relationship } from './project'

type AttributeSpec = Pick<Attribute, 'name'> & Partial<Omit<Attribute, 'id' | 'name'>>
type EntitySpec = { name: string; x: number; y: number; attributes: AttributeSpec[]; weak?: boolean }
type LinkSpec = { name: string; a: string; b: string; aMax: 1 | 'N'; bMax: 1 | 'N'; aMin?: 0 | 1; bMin?: 0 | 1;
  offset?: number; identifying?: boolean; attributes?: AttributeSpec[]; roles?: [string, string] }

const key = (name: string): AttributeSpec => ({ name, isKey: true, dataType: 'integer' })
const text = (name: string): AttributeSpec => ({ name, dataType: 'text' })
const date = (name: string): AttributeSpec => ({ name, dataType: 'date' })
const decimal = (name: string): AttributeSpec => ({ name, dataType: 'decimal' })
const node = (name: string, x: number, y: number, attributes: AttributeSpec[], weak = false): EntitySpec => ({ name, x, y, attributes, weak })
const link = (name: string, a: string, b: string, aMax: 1 | 'N', bMax: 1 | 'N', options: Partial<LinkSpec> = {}): LinkSpec =>
  ({ name, a, b, aMax, bMax, ...options })

function build(name: string, description: string, entities: EntitySpec[], links: LinkSpec[]): ProjectFile {
  const project = createProject(name)
  project.project.description = description
  const view = project.diagrams[0]
  const model = project.models.er
  function makeAttributes(specs: AttributeSpec[]) {
    return specs.map((spec) => ({ ...createAttribute(spec.name), ...spec }))
  }
  const positions = new Map(entities.map((spec) => {
    const entity: Entity = { id: newId(), name: spec.name, weak: !!spec.weak, attributes: makeAttributes(spec.attributes) }
    model.entities.push(entity)
    view.nodes.push({ elementId: entity.id, x: spec.x, y: spec.y })
    return [spec.name, { entity, x: spec.x, y: spec.y }]
  }))
  for (const spec of links) {
    const a = positions.get(spec.a)!
    const b = positions.get(spec.b)!
    const relation: Relationship = { id: newId(), name: spec.name, identifying: spec.identifying, attributes: makeAttributes(spec.attributes ?? []), ends: [
      { entityId: a.entity.id, min: spec.aMin ?? 0, max: spec.aMax, role: spec.roles?.[0] },
      { entityId: b.entity.id, min: spec.bMin ?? 1, max: spec.bMax, role: spec.roles?.[1] },
    ] }
    model.relationships.push(relation)
    if (spec.identifying) b.entity.identifyingRelationshipId = relation.id
    view.nodes.push({ elementId: relation.id, x: (a.x + b.x) / 2 + (a === b ? 230 : 0), y: (a.y + b.y) / 2 + (spec.offset ?? 0) })
  }
  const conversion = convertEr(project)
  if (conversion.errors.length) throw new Error(conversion.errors[0].text)
  project.models.relational = conversion.model
  return project
}

function library() {
  return build('Biblioteca', 'Ejemplares dependientes de un libro y registro de préstamos.', [
    node('Libro', 230, 240, [{ ...text('isbn'), isKey: true }, text('título')]),
    node('Ejemplar', 650, 240, [key('número'), text('estado')], true),
    node('Préstamo', 650, 605, [key('id_préstamo'), date('inicio'), { ...date('devolución'), isOptional: true }]),
    node('Socio', 230, 605, [key('id_socio'), text('nombre')]),
  ], [
    link('identifica', 'Libro', 'Ejemplar', 'N', 1, { identifying: true }),
    link('se presta', 'Ejemplar', 'Préstamo', 'N', 1),
    link('solicita', 'Socio', 'Préstamo', 'N', 1),
  ])
}

function shop() {
  return build('Tienda', 'Pedidos con varios productos y cantidades por línea.', [
    node('Cliente', 220, 260, [key('id_cliente'), { ...text('correo'), isUnique: true }]),
    node('Pedido', 620, 260, [key('id_pedido'), date('fecha')]),
    node('Producto', 1070, 260, [key('id_producto'), text('nombre'), decimal('precio')]),
    node('Categoría', 1070, 620, [key('id_categoría'), text('nombre')]),
  ], [
    link('realiza', 'Cliente', 'Pedido', 'N', 1),
    link('detalle', 'Pedido', 'Producto', 'N', 'N', { bMin: 0, attributes: [{ name: 'cantidad', dataType: 'integer' }, decimal('precio_unitario')] }),
    link('clasifica', 'Categoría', 'Producto', 'N', 1, { bMin: 0 }),
  ])
}

function hospital() {
  return build('Hospital', 'Consultas, profesionales, pacientes y especialidades.', [
    node('Paciente', 230, 250, [key('id_paciente'), text('nombre'), date('nacimiento')]),
    node('Consulta', 680, 250, [key('id_consulta'), { name: 'fecha_hora', dataType: 'datetime' }, { ...text('observaciones'), isOptional: true }]),
    node('Profesional', 680, 640, [key('id_profesional'), text('nombre'), { ...text('colegiado'), isUnique: true }]),
    node('Especialidad', 230, 640, [key('id_especialidad'), text('nombre')]),
  ], [
    link('recibe', 'Paciente', 'Consulta', 'N', 1),
    link('atiende', 'Profesional', 'Consulta', 'N', 1),
    link('agrupa', 'Especialidad', 'Profesional', 'N', 1),
  ])
}

function university() {
  return build('Universidad', 'Matrículas, docencia y prerrequisitos entre asignaturas.', [
    node('Estudiante', 230, 260, [key('id_estudiante'), text('nombre')]),
    node('Asignatura', 665, 260, [key('id_asignatura'), text('título'), { name: 'créditos', dataType: 'integer' }]),
    node('Profesorado', 665, 655, [key('id_profesor'), text('nombre'), { ...text('teléfono'), isMultivalued: true }]),
  ], [
    link('matrícula', 'Estudiante', 'Asignatura', 'N', 'N', { bMin: 0, attributes: [{ name: 'curso', dataType: 'integer' }, decimal('calificación')] }),
    link('imparte', 'Profesorado', 'Asignatura', 'N', 1),
    link('prerrequisito', 'Asignatura', 'Asignatura', 'N', 'N', { bMin: 0, roles: ['previa', 'posterior'] }),
  ])
}

function sales() {
  const project = build('Ventas en estrella', 'Una fila por línea de tique. Medidas aditivas: unidades, importe y coste.', [
    node('Venta', 715, 530, [key('id_línea'), text('tique'), { name: 'unidades', dataType: 'integer' }, decimal('importe'), decimal('coste')]),
    node('Fecha', 715, 165, [key('id_fecha'), date('día'), { name: 'mes', dataType: 'integer' }, { name: 'trimestre', dataType: 'integer' }, { name: 'año', dataType: 'integer' }]),
    node('Producto', 250, 530, [key('id_producto'), text('nombre'), text('categoría')]),
    node('Tienda', 1180, 530, [key('id_tienda'), text('municipio'), text('provincia')]),
    node('Canal', 715, 895, [key('id_canal'), text('nombre')]),
  ], [
    link('ocurre en', 'Fecha', 'Venta', 'N', 1),
    link('incluye', 'Producto', 'Venta', 'N', 1),
    link('registra', 'Tienda', 'Venta', 'N', 1),
    link('usa', 'Canal', 'Venta', 'N', 1),
  ])
  project.project.tags = ['esquema-estrella']
  const coordinates: Record<string, [number, number]> = { venta: [520, 360], fecha: [520, 60], producto: [110, 360], tienda: [930, 360], canal: [520, 660] }
  project.relationalLayout = { algorithm: 'snowflake', positions: project.models.relational!.tables.map((table) => ({
    id: table.id, x: coordinates[table.name][0], y: coordinates[table.name][1],
  })) }
  return project
}

export const examples = [
  { id: 'library', name: 'Biblioteca', description: 'Libros, ejemplares débiles y préstamos de socios.', create: library },
  { id: 'shop', name: 'Tienda', description: 'Pedidos, productos y cantidades en una relación N:M.', create: shop },
  { id: 'hospital', name: 'Hospital', description: 'Pacientes, consultas y especialidades.', create: hospital },
  { id: 'university', name: 'Universidad', description: 'Matrículas, docencia y prerrequisitos reflexivos.', create: university },
  { id: 'sales', name: 'Ventas en estrella', description: 'Hecho Venta y dimensiones Fecha, Producto, Tienda y Canal. Una fila por línea de tique.', create: sales },
] as const
