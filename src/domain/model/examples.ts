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
  return build('Biblioteca', [
    'La biblioteca quiere localizar sus ejemplares y consultar el historial de préstamos de cada socio o ejemplar.',
    'Cada libro del catálogo tiene un ISBN único y un título. Puede estar catalogado sin existencias o disponer de varios ejemplares. De cada ejemplar se registra su estado y un número que se asigna dentro del ISBN. El ejemplar número 1 del libro A es distinto del ejemplar número 1 del libro B.',
    'Cada socio se registra con identificador y nombre. Un socio puede no haber pedido ningún préstamo o haber realizado varios. Cada préstamo tiene identificador y fecha de inicio, corresponde a un único socio y a un único ejemplar. La fecha de devolución queda pendiente mientras el préstamo está abierto. Un ejemplar puede pasar por varios préstamos sucesivos y todo su historial se conserva.',
    'Identifica la entidad débil, su clave parcial y la relación que aporta la otra parte de la clave. Tras convertir a tablas, verifica que se pueden registrar los dos ejemplares número 1 y que cada préstamo sigue haciendo referencia al ejemplar correcto.',
  ].join('\n\n'), [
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
  return build('Tienda', [
    'Una tienda necesita saber quién hizo cada pedido, qué productos compró y cuánto pagó. El catálogo conserva el precio vigente y cada pedido conserva el precio de la compra.',
    'Cada cliente tiene un identificador y un correo único. Puede registrarse antes de comprar o hacer varios pedidos. Cada pedido tiene número, fecha y un único cliente. Cada producto tiene un identificador, nombre y precio de catálogo. Un producto puede pertenecer como máximo a una categoría, que tiene un identificador y un nombre. Una categoría puede quedar vacía o agrupar varios productos.',
    'Un pedido registrado incluye al menos un producto. Cada producto puede estar en cero o varios pedidos, y aparece como máximo una vez por pedido. En esa línea se guardan las unidades y el precio unitario aplicado. Si el mismo cliente pide dos unidades, se guarda una línea con cantidad 2.',
    'Decide dónde guardar la cantidad y el precio aplicado. Convierte el modelo a relacional y localiza la tabla del detalle. Comprueba qué datos cambian si el precio actual sube después de haber vendido el producto.',
  ].join('\n\n'), [
    node('Cliente', 220, 260, [key('id_cliente'), { ...text('correo'), isUnique: true }]),
    node('Pedido', 620, 260, [key('id_pedido'), date('fecha')]),
    node('Producto', 1070, 260, [key('id_producto'), text('nombre'), decimal('precio')]),
    node('Categoría', 1070, 620, [key('id_categoría'), text('nombre')]),
  ], [
    link('realiza', 'Cliente', 'Pedido', 'N', 1),
    link('detalle', 'Pedido', 'Producto', 'N', 'N', { aMin: 1, bMin: 0, attributes: [{ name: 'cantidad', dataType: 'integer' }, decimal('precio_unitario')] }),
    link('clasifica', 'Categoría', 'Producto', 'N', 1, { bMin: 0 }),
  ])
}

function hospital() {
  return build('Hospital', [
    'El hospital necesita consultar la agenda de cada profesional y el historial de atención de cada paciente. Una visita concreta debe poder localizarse aunque un mismo paciente vuelva a ver al mismo profesional.',
    'De cada paciente se registra identificador, nombre y fecha de nacimiento. De cada profesional se guarda un identificador, nombre y número de colegiado único. Cada profesional pertenece a una sola especialidad en este ejercicio. Cada especialidad tiene identificador y nombre, y puede agrupar a varios profesionales o quedar vacante.',
    'Cada consulta se identifica con un número propio y registra fecha y hora. Corresponde a un único paciente y a un único profesional y puede incorporar observaciones. Puede haber pacientes registrados que todavía no tienen citas, y profesionales que aún no tienen consultas asignadas.',
    'Representa ambas asignaciones, marca la unicidad del número de colegiado y la opcionalidad de las observaciones. Verifica que se pueden anotar dos consultas entre el mismo profesional y el mismo paciente en días distintos.',
  ].join('\n\n'), [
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
  return build('Universidad', [
    'Una universidad quiere consultar las asignaturas cursadas por cada estudiante, quién es responsable de cada asignatura y qué conocimientos previos se exigen.',
    'Cada estudiante tiene identificador y nombre. De cada asignatura se registran código, título y créditos. Cada docente tiene identificador, nombre y puede registrar varios teléfonos. Una asignatura tiene un único docente responsable y un docente puede responsabilizarse de varias asignaturas o de ninguna.',
    'Un estudiante puede matricularse en varias asignaturas y una asignatura puede recibir a varios estudiantes. Este registro recoge una matrícula evaluada por pareja estudiante y asignatura, con el curso académico y la calificación. Una asignatura puede exigir varias asignaturas previas y puede ser requisito de otras. Por ejemplo, Bases de Datos I puede ser previa a Bases de Datos II.',
    'Representa el prerrequisito con dos papeles distintos y coloca el curso y la calificación donde corresponda. Convierte el modelo y localiza las tablas que permiten registrar los teléfonos, las matrículas y las dependencias entre asignaturas.',
  ].join('\n\n'), [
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
  const project = build('Ventas en estrella', [
    'Una fila por línea de tique. Medidas aditivas de cada línea: unidades, importe y coste.',
    'Una cadena comercial quiere comparar las ventas por fecha, producto, tienda y canal. Dos productos del mismo tique generan dos filas. Cada línea lleva su identificador y el número de tique. Un tique con dos líneas de 15 y 20 euros aporta 35 euros al total de ventas.',
    'Cada línea se vincula con una fecha, un producto, una tienda y un canal. Una misma combinación puede repetirse en distintos tiques. La dimensión Fecha guarda día, mes, trimestre y año. Producto guarda nombre y categoría. Tienda guarda municipio y provincia. Canal distingue opciones como web o presencial.',
    'Identifica el hecho, sus medidas, la granularidad y las cuatro dimensiones. Comprueba que se pueden calcular el total de unidades por categoría y trimestre, y el margen por provincia y canal sumando el importe y restando el coste.',
  ].join('\n\n'), [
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
