import { build, key, text, date, decimal, node, link, type EntitySpec, type LinkSpec } from './exampleBuilder'
import { advancedExample } from './advancedExample'
import { exampleProject, type ProjectFile } from './project'
import { highlightExampleStatement, type ExampleKeywords } from './problemAnnotations'
import { practiceExamples } from './practiceExamples'
import { themeExamples } from './themeExamples'
import { everydayExamples } from './everydayExamples'
import { ecommerceExample } from './ecommerceExample'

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

function sportsClub() {
  return build('Club deportivo', [
    'Un club quiere consultar a qué equipo pertenece cada deportista y quién lo entrena.',
    'Cada deportista tiene un identificador y un nombre. Puede inscribirse antes de que le asignen equipo o pertenecer a un único equipo. Un equipo tiene código y nombre, y puede estar vacío o reunir varios deportistas.',
    'Todo equipo tiene un entrenador responsable. De cada entrenador se guarda su identificador y su nombre. Un entrenador puede estar sin equipo o ser responsable de varios equipos.',
    'Representa las dos relaciones y comprueba qué referencias admiten un valor nulo.',
  ].join('\n\n'), [
    node('Entrenador', 220, 280, [key('id_entrenador'), text('nombre')]),
    node('Equipo', 640, 280, [key('código'), text('nombre')]),
    node('Deportista', 1060, 280, [key('id_deportista'), text('nombre')]),
  ], [
    link('entrena', 'Entrenador', 'Equipo', 'N', 1),
    link('pertenece', 'Equipo', 'Deportista', 'N', 1, { bMin: 0 }),
  ])
}

function festival() {
  return build('Festival de música', [
    'Un festival programa actuaciones en varios escenarios y registra a los artistas que participan.',
    'Cada escenario tiene un código, un nombre y un aforo. Cada actuación tiene identificador, hora de inicio y un único escenario. Un escenario puede quedar sin actuaciones o albergar varias.',
    'Cada artista tiene un identificador y un nombre artístico. Una actuación reúne uno o varios artistas, y un artista puede intervenir en varias actuaciones o todavía no tener ninguna. De cada participación se guarda el orden de salida.',
    'Localiza la tabla asociativa y explica por qué el orden de salida no pertenece únicamente al artista ni a la actuación.',
  ].join('\n\n'), [
    node('Escenario', 220, 280, [key('código'), text('nombre'), { name: 'aforo', dataType: 'integer' }]),
    node('Actuación', 640, 280, [key('id_actuación'), { name: 'inicio', dataType: 'datetime' }]),
    node('Artista', 1060, 280, [key('id_artista'), text('nombre artístico')]),
  ], [
    link('programa', 'Escenario', 'Actuación', 'N', 1),
    link('participación', 'Actuación', 'Artista', 'N', 'N', { aMin: 1, bMin: 0, attributes: [{ name: 'orden de salida', dataType: 'integer' }] }),
  ])
}

function workshop() {
  return build('Taller de reparaciones', [
    'Un taller conserva el historial de intervenciones de los vehículos que atiende.',
    'Cada vehículo se identifica por su matrícula y registra su modelo. Puede no tener intervenciones aún o acumular varias. Una intervención pertenece siempre a un único vehículo y se identifica por su número dentro de ese vehículo.',
    'De cada intervención se registra la fecha y el diagnóstico. Un mecánico puede realizar cero o más intervenciones. Cada intervención tiene un único mecánico responsable, del que se registra identificador y nombre.',
    'Comprueba que dos vehículos pueden tener una intervención con el mismo número. Identifica la clave parcial y la referencia que completa su clave.',
  ].join('\n\n'), [
    node('Vehículo', 220, 280, [{ ...text('matrícula'), isKey: true }, text('modelo')]),
    node('Intervención', 640, 280, [key('número'), date('fecha'), text('diagnóstico')], true),
    node('Mecánico', 1060, 280, [key('id_mecánico'), text('nombre')]),
  ], [
    link('identifica', 'Vehículo', 'Intervención', 'N', 1, { identifying: true }),
    link('realiza', 'Mecánico', 'Intervención', 'N', 1),
  ])
}

function hotel() {
  return build('Reservas hoteleras', [
    'Una cadena registra qué habitaciones incluye cada reserva, quién la solicita y en qué hotel se aloja.',
    'Cada hotel tiene identificador y nombre. Cada habitación pertenece a un único hotel y tiene número, tipo y capacidad. Dos hoteles pueden usar el mismo número de habitación. Cada cliente tiene identificador y nombre.',
    'Cada reserva registra identificador, entrada y salida, y un único cliente. Una reserva incluye al menos una habitación, y una habitación puede aparecer en varias reservas en fechas distintas. Cada asignación guarda la tarifa acordada.',
    'Representa la clave de la habitación y la relación de asignación. Discute cómo aplicar la regla que impide reservas solapadas para la misma habitación.',
  ].join('\n\n'), [
    node('Hotel', 220, 250, [key('id_hotel'), text('nombre')]),
    node('Habitación', 650, 250, [key('número'), text('tipo'), { name: 'capacidad', dataType: 'integer' }], true),
    node('Cliente', 220, 650, [key('id_cliente'), text('nombre')]),
    node('Reserva', 650, 650, [key('id_reserva'), date('entrada'), date('salida')]),
  ], [
    link('identifica', 'Hotel', 'Habitación', 'N', 1, { identifying: true }),
    link('solicita', 'Cliente', 'Reserva', 'N', 1),
    link('asignación', 'Reserva', 'Habitación', 'N', 'N', { aMin: 1, bMin: 0, attributes: [decimal('tarifa')] }),
  ])
}

function museum() {
  return build('Museo y salas', [
    'Un museo organiza su colección permanente y quiere localizar cada obra.',
    'Cada sala se identifica por su código y tiene un nombre y una planta. Puede estar vacía o exponer varias obras.',
    'Cada obra tiene un número de inventario y un título. Puede estar en almacén o estar expuesta en una única sala.',
    'Representa la relación de exposición. Comprueba qué columna queda vacía mientras una obra está en almacén.',
  ].join('\n\n'), [
    node('Sala', 220, 280, [key('código'), text('nombre'), { name: 'planta', dataType: 'integer' }]),
    node('Obra', 650, 280, [key('inventario'), text('título')]),
  ], [link('expone', 'Sala', 'Obra', 'N', 1, { bMin: 0 })])
}

function radio() {
  return build('Radio comunitaria', [
    'Una emisora registra sus programas, las emisiones concretas y las personas que presentan cada programa.',
    'Cada programa tiene código y título. Puede registrar varias emisiones o ninguna. Cada emisión tiene identificador, fecha y hora y corresponde a un único programa.',
    'Cada presentador tiene identificador y nombre. Un programa puede contar con varios presentadores o estar pendiente de asignación. Un presentador puede participar en varios programas. En cada participación se acuerda una función editorial.',
    'Convierte el modelo a tablas y comprueba dónde se guarda la función editorial sin duplicar presentadores ni emisiones.',
  ].join('\n\n'), [
    node('Emisión', 220, 280, [key('id_emisión'), { name: 'inicio', dataType: 'datetime' }]),
    node('Programa', 650, 280, [key('código'), text('título')]),
    node('Presentador', 1080, 280, [key('id_presentador'), text('nombre')]),
  ], [
    link('se emite', 'Programa', 'Emisión', 'N', 1),
    link('participación', 'Programa', 'Presentador', 'N', 'N', { bMin: 0, attributes: [text('función editorial')] }),
  ])
}

function assembly() {
  return build('Fabricación de componentes', [
    'Una fábrica necesita conocer la composición de sus productos y registrar las revisiones de diseño.',
    'Cada componente tiene un código y una descripción. Un componente puede ser una pieza simple o incluir varios componentes. Una misma pieza puede utilizarse en varios conjuntos. Por cada inclusión se registra la cantidad necesaria.',
    'Cada revisión se identifica por su número dentro del componente y registra la fecha de aprobación. Un componente puede no tener revisiones todavía o tener varias. Una revisión pertenece a un único componente.',
    'Distingue los roles de conjunto y pieza en la relación reflexiva. Identifica la clave parcial de una revisión y analiza cómo evitar ciclos de composición.',
  ].join('\n\n'), [
    node('Componente', 300, 240, [key('código'), text('descripción')]),
    node('Revisión', 300, 650, [key('número'), date('fecha de aprobación')], true),
  ], [
    link('composición', 'Componente', 'Componente', 'N', 'N', { bMin: 0, roles: ['conjunto', 'pieza'], attributes: [{ name: 'cantidad', dataType: 'integer' }] }),
    link('identifica', 'Componente', 'Revisión', 'N', 1, { identifying: true }),
  ])
}

export const difficultyLabels = { basic: 'Básico', intermediate: 'Intermedio', advanced: 'Avanzado' } as const
export const topicLabels = {
  relations: 'Relaciones y cardinalidades', weak: 'Entidades débiles', attributes: 'Atributos',
  hierarchy: 'Jerarquías', reflexive: 'Relaciones reflexivas', dimensional: 'Modelo dimensional',
  sql: 'SQL', normalization: 'Dependencias funcionales',
  culture: 'Cultura y ocio', sustainability: 'Vida cotidiana y sostenibilidad',
  science: 'Ciencia y naturaleza', logistics: 'Negocios y logística',
} as const

export const exerciseLabels = {
  model: 'Modelo resuelto', reverse: 'Ingeniería inversa', normalization: 'Normalización',
  statement: 'Enunciado sin pistas', annotated: 'Enunciado con resaltados',
} as const

export type GalleryExample = {
  id: string
  name: string
  description: string
  difficulty: keyof typeof difficultyLabels
  topics: readonly (keyof typeof topicLabels)[]
  kind?: keyof typeof exerciseLabels
  create: () => ProjectFile
}

function annotated(example: GalleryExample, keywords: ExampleKeywords): GalleryExample {
  return { ...example, create() {
    const project = example.create()
    highlightExampleStatement(project, keywords)
    return project
  } }
}

function solvedExample(entry: Omit<GalleryExample, 'create'>, statement: string[], entities: EntitySpec[],
  links: LinkSpec[], keywords: ExampleKeywords) {
  return annotated({ ...entry, create: () => build(entry.name, statement.join('\n\n'), entities, links) }, keywords)
}

const additionalSolved = [
  solvedExample({ id: 'cinema', name: 'Cine de barrio', difficulty: 'basic', topics: ['relations', 'attributes'],
    description: 'Películas que se proyectan en varias sesiones.' }, [
    'Un cine conserva una cartelera de películas y sesiones.', 'Cada película tiene código y título.',
    'Una película puede tener varias sesiones. Cada sesión proyecta una única película y guarda su hora de inicio.',
    'Verifica la clave foránea de la sesión en el modelo relacional.',
  ], [
    node('Película', 210, 230, [key('código'), text('título')]),
    node('Sesión', 650, 230, [key('id_sesión'), { name: 'inicio', dataType: 'datetime' }]),
  ], [link('proyecta', 'Película', 'Sesión', 'N', 1)], {
    entity: ['película', 'películas', 'sesión', 'sesiones'], attribute: ['código', 'título', 'hora de inicio'],
    relationship: ['proyecta'], rule: ['una única película'],
  }),
  solvedExample({ id: 'passports', name: 'Acreditaciones de voluntariado', difficulty: 'basic', topics: ['relations'],
    description: 'Acreditaciones opcionales con una relación uno a uno.' }, [
    'Un programa emite acreditaciones para sus voluntarios.', 'Cada voluntario se identifica con código y nombre.',
    'Una acreditación pertenece a un único voluntario. Un voluntario puede carecer de acreditación o tener solo una.',
    'Comprueba qué restricción impide asignar dos acreditaciones a la misma persona.',
  ], [
    node('Voluntario', 210, 230, [key('código'), text('nombre')]),
    node('Acreditación', 650, 230, [key('número'), date('emisión')]),
  ], [link('acredita', 'Voluntario', 'Acreditación', 1, 1)], {
    entity: ['voluntario', 'voluntarios', 'acreditación', 'acreditaciones'], attribute: ['código', 'nombre'],
    relationship: ['pertenece'], rule: ['tener solo una'],
  }),
  solvedExample({ id: 'farm', name: 'Cooperativa agrícola', difficulty: 'intermediate', topics: ['relations', 'attributes'],
    description: 'Cultivos en varias parcelas con una superficie por asignación.' }, [
    'Una cooperativa distribuye sus cultivos entre parcelas.', 'Cada parcela tiene código y nombre. Cada cultivo tiene código y variedad.',
    'Una parcela puede dedicarse a varios cultivos y un cultivo puede ocupar varias parcelas. La asignación guarda la superficie.',
    'Localiza la tabla asociativa y explica dónde se guarda la superficie total de cada asignación.',
  ], [
    node('Parcela', 210, 230, [key('código'), text('nombre')]),
    node('Cultivo', 650, 230, [key('código'), text('variedad')]),
  ], [link('asignación', 'Parcela', 'Cultivo', 'N', 'N', { bMin: 0, attributes: [decimal('superficie')] })], {
    entity: ['parcela', 'parcelas', 'cultivo', 'cultivos'], attribute: ['código', 'variedad', 'superficie'],
    relationship: ['asignación'], rule: ['varios cultivos', 'varias parcelas'],
  }),
  solvedExample({ id: 'courses-editions', name: 'Ediciones de un curso', difficulty: 'intermediate', topics: ['weak', 'relations'],
    description: 'Ediciones numeradas dentro de cada curso.' }, [
    'Un centro publica cursos y va añadiendo ediciones.', 'Cada curso tiene un código y un título.',
    'Una edición tiene una fecha de inicio. El número de edición se asigna dentro de su curso y los cursos pueden no tener aún ediciones.',
    'Inspecciona la clave de la edición y explica qué parte aporta el curso.',
  ], [
    node('Curso', 210, 230, [key('código'), text('título')]),
    node('Edición', 650, 230, [key('número'), date('inicio')], true),
  ], [link('identifica', 'Curso', 'Edición', 'N', 1, { identifying: true })], {
    entity: ['curso', 'cursos'], weak: ['edición', 'ediciones'], attribute: ['código', 'título', 'fecha de inicio', 'número'],
    relationship: ['se asigna'], rule: ['dentro de su curso'],
  }),
  solvedExample({ id: 'rail', name: 'Conexiones ferroviarias', difficulty: 'advanced', topics: ['reflexive', 'relations', 'attributes'],
    description: 'Relaciones reflexivas con origen, destino y duración.' }, [
    'Una empresa ferroviaria registra sus estaciones y conexiones.', 'Cada estación tiene código y nombre.',
    'Cada conexión une una estación de origen con una estación de destino. Una estación puede ocupar ambos papeles en distintas conexiones.',
    'Comprueba cómo el modelo distingue los dos sentidos y dónde se guarda la duración del viaje.',
  ], [
    node('Estación', 360, 260, [key('código'), text('nombre')]),
  ], [link('conexión', 'Estación', 'Estación', 'N', 'N', { bMin: 0, roles: ['origen', 'destino'], attributes: [decimal('duración')] })], {
    entity: ['estación', 'estaciones'], attribute: ['código', 'nombre', 'duración'],
    relationship: ['conexión', 'conexiones'], rule: ['ambos papeles'],
  }),
]

export const examples: readonly GalleryExample[] = [
  { id: 'orders', name: 'Clientes y pedidos', difficulty: 'basic', topics: ['relations', 'attributes'],
    description: 'Una relación 1:N con participación opcional para el cliente.', create: exampleProject },
  annotated({ id: 'club', name: 'Club deportivo', difficulty: 'basic', topics: ['relations', 'attributes'],
    description: 'Equipos, deportistas y entrenadores con asignaciones opcionales.', create: sportsClub }, {
    entity: ['deportista', 'deportistas', 'equipo', 'equipos', 'entrenador'],
    attribute: ['identificador', 'código', 'nombre'], relationship: ['pertenece', 'entrena'],
    rule: ['único equipo', 'puede estar vacío', 'varios equipos'],
  }),
  annotated({ id: 'museum', name: 'Museo y salas', difficulty: 'basic', topics: ['relations', 'attributes'],
    description: 'Obras en exposición y en almacén con una referencia opcional.', create: museum }, {
    entity: ['sala', 'salas', 'obra', 'obras'], attribute: ['código', 'nombre', 'planta', 'número de inventario', 'título'],
    relationship: ['exposición', 'expuesta'], rule: ['puede estar vacía', 'varias obras', 'única sala'],
  }),
  annotated({ id: 'hospital', name: 'Hospital', difficulty: 'basic', topics: ['relations', 'attributes'],
    description: 'Pacientes, consultas y especialidades.', create: hospital }, {
    entity: ['paciente', 'pacientes', 'consulta', 'consultas', 'profesional', 'profesionales', 'especialidad'],
    attribute: ['fecha de nacimiento', 'número de colegiado', 'observaciones'], relationship: ['asignaciones'],
    rule: ['único paciente', 'único profesional', 'puede incorporar'],
  }),
  annotated({ id: 'library', name: 'Biblioteca', difficulty: 'intermediate', topics: ['weak', 'relations'],
    description: 'Libros, ejemplares débiles y préstamos de socios.', create: library }, {
    entity: ['libro', 'socio', 'préstamo', 'préstamos'], weak: ['ejemplar', 'ejemplares', 'entidad débil'],
    attribute: ['ISBN', 'título', 'estado', 'fecha de inicio', 'fecha de devolución', 'clave parcial'],
    relationship: ['realizado', 'corresponde'], rule: ['único socio', 'único ejemplar', 'varios préstamos'],
  }),
  annotated({ id: 'shop', name: 'Tienda', difficulty: 'intermediate', topics: ['relations', 'attributes'],
    description: 'Pedidos, productos y cantidades en una relación N:M.', create: shop }, {
    entity: ['cliente', 'pedido', 'producto', 'productos', 'categoría'],
    attribute: ['correo', 'cantidad', 'precio unitario aplicado', 'precio de catálogo'],
    relationship: ['pertenecer', 'incluye'], rule: ['al menos un producto', 'como máximo una vez', 'cero o varios pedidos'],
  }),
  annotated({ id: 'festival', name: 'Festival de música', difficulty: 'intermediate', topics: ['relations', 'attributes'],
    description: 'Actuaciones con varios artistas y un orden de salida por participación.', create: festival }, {
    entity: ['actuación', 'actuaciones', 'escenario', 'escenarios', 'artista', 'artistas'],
    attribute: ['identificador', 'aforo', 'nombre artístico', 'orden de salida', 'hora de inicio'],
    relationship: ['participación', 'intervenir'], rule: ['único escenario', 'uno o varios artistas'],
  }),
  annotated({ id: 'workshop', name: 'Taller de reparaciones', difficulty: 'intermediate', topics: ['weak', 'relations'],
    description: 'Intervenciones numeradas por vehículo y asignadas a un mecánico.', create: workshop }, {
    entity: ['vehículo', 'vehículos', 'mecánico'], weak: ['intervención', 'intervenciones'],
    attribute: ['matrícula', 'modelo', 'número', 'diagnóstico', 'clave parcial'],
    relationship: ['realizar', 'pertenece'], rule: ['único vehículo', 'cero o más', 'único mecánico'],
  }),
  annotated({ id: 'radio', name: 'Radio comunitaria', difficulty: 'intermediate', topics: ['relations', 'attributes'],
    description: 'Emisiones de programas y funciones acordadas con sus presentadores.', create: radio }, {
    entity: ['programa', 'programas', 'emisión', 'emisiones', 'presentador', 'presentadores'],
    attribute: ['código', 'título', 'fecha y hora', 'función editorial'], relationship: ['participación', 'participar'],
    rule: ['varias emisiones o ninguna', 'único programa', 'varios presentadores'],
  }),
  annotated({ id: 'university', name: 'Universidad', difficulty: 'advanced', topics: ['reflexive', 'attributes', 'relations'],
    description: 'Matrículas, docencia y prerrequisitos reflexivos.', create: university }, {
    entity: ['estudiante', 'estudiantes', 'asignatura', 'asignaturas', 'docente'],
    attribute: ['identificador', 'créditos', 'teléfonos', 'curso académico', 'calificación'],
    relationship: ['matrícula', 'matricularse', 'prerrequisito'], rule: ['único docente', 'varios estudiantes', 'varias asignaturas'],
  }),
  annotated({ id: 'sales', name: 'Ventas en estrella', difficulty: 'advanced', topics: ['dimensional', 'attributes'],
    description: 'Hecho Venta y dimensiones Fecha, Producto, Tienda y Canal. Una fila por línea de tique.', create: sales }, {
    entity: ['hecho', 'Fecha', 'Producto', 'Tienda', 'Canal'], attribute: ['unidades', 'importe', 'coste', 'número de tique', 'trimestre'],
    relationship: ['se vincula'], rule: ['Una fila por línea de tique', 'puede repetirse'],
  }),
  { id: 'campus', name: 'Campus de formación', difficulty: 'advanced', topics: ['hierarchy', 'weak', 'reflexive', 'attributes', 'relations'],
    description: 'Jerarquías de personas, ediciones débiles y cardinalidades exactas.', create: advancedExample },
  annotated({ id: 'hotel', name: 'Reservas hoteleras', difficulty: 'advanced', topics: ['weak', 'relations', 'attributes'],
    description: 'Habitaciones identificadas por hotel y tarifas por asignación.', create: hotel }, {
    entity: ['hotel', 'hoteles', 'reserva', 'reservas', 'cliente'], weak: ['habitación', 'habitaciones'],
    attribute: ['número', 'capacidad', 'entrada', 'salida', 'tarifa acordada'],
    relationship: ['asignación', 'solicita'], rule: ['al menos una habitación', 'único hotel', 'reservas solapadas'],
  }),
  annotated({ id: 'assembly', name: 'Fabricación de componentes', difficulty: 'advanced', topics: ['weak', 'reflexive', 'attributes'],
    description: 'Composición recursiva de piezas y revisiones con clave parcial.', create: assembly }, {
    entity: ['componente', 'componentes'], weak: ['revisión', 'revisiones'],
    attribute: ['código', 'descripción', 'cantidad', 'número', 'fecha de aprobación'],
    relationship: ['inclusión', 'composición'], rule: ['varios conjuntos', 'único componente', 'evitar ciclos'],
  }),
  ...additionalSolved,
  ...themeExamples,
  ...everydayExamples,
  ecommerceExample,
  ...practiceExamples,
]
