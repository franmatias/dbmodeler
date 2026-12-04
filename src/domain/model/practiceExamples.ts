import type { GalleryExample } from './examples'
import type { NormalizationExercise } from './normalization'
import { highlightExampleStatement, type ExampleKeywords } from './problemAnnotations'
import { createProject } from './project'

type PracticeKind = 'reverse' | 'normalization' | 'statement' | 'annotated'
type Practice = Omit<GalleryExample, 'create' | 'kind'> & {
  kind: PracticeKind
  statement: string[]
  sql?: string
  normalization?: NormalizationExercise
  keywords?: ExampleKeywords
}

function practice({ statement, sql, normalization, keywords, ...entry }: Practice): GalleryExample {
  return { ...entry, create() {
    const project = createProject(entry.name)
    const description = statement.join('\n\n')
    Object.assign(project.project, { description, exerciseKind: entry.kind })
    if (sql !== undefined) project.project.reverseSql = sql.trim()
    if (normalization) project.normalization = { ...normalization, description }
    if (entry.kind === 'annotated') highlightExampleStatement(project, keywords ?? {
      entity: ['lector', 'lectores', 'libro', 'libros', 'club', 'clubes'],
      attribute: ['identificador', 'nombre', 'título', 'fecha de incorporación', 'fecha de lectura'],
      relationship: ['se une', 'lee', 'organiza'], rule: ['varios clubes', 'varios libros', 'una única lectura'],
    })
    return project
  } }
}

const reading = [
  'La biblioteca municipal coordina clubes de lectura. Cada club tiene un identificador y un nombre.',
  'Cada lector tiene un identificador y un nombre. Un lector se une a uno o varios clubes y se registra su fecha de incorporación a cada club. Un club puede tener varios lectores.',
  'Cada libro tiene identificador y título. Cada club lee varios libros y un libro puede aparecer en varios clubes. Debe conservarse la fecha de lectura. Para simplificar, cada club organiza una única lectura de cada libro.',
  'Identifica las entidades, las relaciones y sus cardinalidades. Decide a qué elemento pertenece cada fecha y construye el diagrama desde cero.',
]

const reversePractices: readonly Practice[] = [
  {
    id: 'reverse-lockers', name: 'Taquillas del centro desde SQL', kind: 'reverse', difficulty: 'basic', topics: ['sql', 'relations'],
    description: 'Una referencia opcional con unicidad.',
    statement: [
      'Un centro quiere saber a quién se ha asignado cada taquilla.', 'Localiza la referencia entre las dos tablas.',
      'Examina qué ocurre con una taquilla todavía libre.', 'Deduce cómo cambia la cardinalidad si se retira la restricción UNIQUE.',
    ],
    sql: `CREATE TABLE estudiante (id INT PRIMARY KEY, nombre VARCHAR(80) NOT NULL);
CREATE TABLE taquilla (id INT PRIMARY KEY, estudiante_id INT UNIQUE,
  FOREIGN KEY (estudiante_id) REFERENCES estudiante(id));`,
  },
  {
    id: 'reverse-deliveries', name: 'Reparto de paquetes desde SQL', kind: 'reverse', difficulty: 'basic', topics: ['sql', 'relations'],
    description: 'Una cadena de referencias con un extremo opcional.',
    statement: [
      'Una agencia organiza paquetes por ruta y asigna repartidores.', 'Compara la obligatoriedad de las dos referencias.',
      'Previsualiza el diagrama y verifica qué tablas se pueden poblar primero.', 'Explica si una ruta puede existir sin repartidor.',
    ],
    sql: `CREATE TABLE repartidor (id INT PRIMARY KEY, nombre VARCHAR(80) NOT NULL);
CREATE TABLE ruta (id INT PRIMARY KEY, repartidor_id INT,
  FOREIGN KEY (repartidor_id) REFERENCES repartidor(id));
CREATE TABLE paquete (id INT PRIMARY KEY, ruta_id INT NOT NULL,
  FOREIGN KEY (ruta_id) REFERENCES ruta(id));`,
  },
  {
    id: 'reverse-game-roster', name: 'Torneo de videojuegos desde SQL', kind: 'reverse', difficulty: 'intermediate', topics: ['sql', 'relations', 'attributes'],
    description: 'Una tabla asociativa que guarda la puntuación de cada partida.',
    statement: [
      'Un torneo registra participantes, partidas y sus puntuaciones.', 'Localiza la clave que impide puntuar dos veces al mismo jugador en una partida.',
      'Previsualiza la importación y comprueba dónde queda la puntuación en el modelo ER.', 'Explica cómo representarías varias rondas puntuables por jugador y partida.',
    ],
    sql: `CREATE TABLE jugador (id INT PRIMARY KEY, alias VARCHAR(40) NOT NULL);
CREATE TABLE partida (id INT PRIMARY KEY, inicio TIMESTAMP NOT NULL);
CREATE TABLE resultado (
  jugador_id INT NOT NULL, partida_id INT NOT NULL, puntos INT NOT NULL,
  PRIMARY KEY (jugador_id, partida_id),
  FOREIGN KEY (jugador_id) REFERENCES jugador(id),
  FOREIGN KEY (partida_id) REFERENCES partida(id));`,
  },
  {
    id: 'reverse-mentors', name: 'Mentoría interna desde SQL', kind: 'reverse', difficulty: 'intermediate', topics: ['sql', 'reflexive'],
    description: 'Una clave foránea reflexiva con dos papeles distintos.',
    statement: [
      'Una empresa registra quién orienta a cada incorporación.', 'Identifica qué dos papeles desempeñan las filas de la misma tabla.',
      'Deduce si una persona puede carecer de mentor o ayudar a varias personas.', 'Explica si la clave foránea, por sí sola, impide una cadena de mentorías cíclica.',
    ],
    sql: `CREATE TABLE empleado (id INT PRIMARY KEY, nombre VARCHAR(80) NOT NULL, mentor_id INT,
  CONSTRAINT fk_mentor FOREIGN KEY (mentor_id) REFERENCES empleado(id));`,
  },
  {
    id: 'reverse-building', name: 'Aulas y edificios desde SQL', kind: 'reverse', difficulty: 'advanced', topics: ['sql', 'weak', 'relations'],
    description: 'Salas con clave compuesta y reservas que referencian ambas columnas.',
    statement: [
      'Un campus permite repetir el número de aula en edificios distintos.', 'Identifica qué par hace única un aula.',
      'Importa el script y comprueba qué columnas de la reserva apuntan al aula.', 'Compara la inferencia automática con una entidad débil que tenga número como clave parcial.',
    ],
    sql: `CREATE TABLE edificio (id INT PRIMARY KEY, nombre VARCHAR(80) NOT NULL);
CREATE TABLE aula (
  edificio_id INT NOT NULL, numero INT NOT NULL, aforo INT NOT NULL,
  PRIMARY KEY (edificio_id, numero), FOREIGN KEY (edificio_id) REFERENCES edificio(id));
CREATE TABLE reserva (
  id INT PRIMARY KEY, edificio_id INT NOT NULL, numero INT NOT NULL, fecha DATE NOT NULL,
  FOREIGN KEY (edificio_id, numero) REFERENCES aula(edificio_id, numero));`,
  },
]

const normalizationPractices: readonly Practice[] = [
  {
    id: 'normalize-contacts', name: 'Contactos de proveedores', kind: 'normalization', difficulty: 'basic', topics: ['normalization', 'attributes'],
    description: 'Una lista de teléfonos almacenada en una sola celda.',
    statement: [
      'Cada proveedor tiene código y nombre.', 'La ficha actual guarda todos sus teléfonos en una lista dentro de una celda.',
      'Explica qué requisito de 1FN incumple esa ficha.', 'Propón una relación para listar cada teléfono y conservar también proveedores sin teléfono.',
    ],
    normalization: { relation: 'Proveedor', attributes: 'codigo, nombre, telefonos', dependencies: 'codigo -> nombre, telefonos', atomic: false },
  },
  {
    id: 'normalize-inventory', name: 'Existencias por almacén', kind: 'normalization', difficulty: 'intermediate', topics: ['normalization'],
    description: 'Una clave compuesta con dos dependencias parciales.',
    statement: [
      'Cada pareja de producto y almacén tiene una cantidad de existencias.', 'El producto determina su descripción y el almacén determina su localidad.',
      'Calcula la clave de la relación y justifica qué columnas dependen solo de parte de ella.', 'Propón tablas en 2FN y comprueba que puedes recuperar las existencias por localidad.',
    ],
    normalization: { relation: 'Existencia', attributes: 'producto, almacen, descripcion, localidad, unidades',
      dependencies: 'producto -> descripcion\nalmacen -> localidad\nproducto, almacen -> unidades', atomic: true },
  },
  {
    id: 'normalize-catalogue', name: 'Catálogo editorial', kind: 'normalization', difficulty: 'intermediate', topics: ['normalization'],
    description: 'Dependencias transitivas entre ISBN, editorial y país.',
    statement: [
      'Cada ISBN identifica el título de una edición y su editorial.', 'Cada editorial tiene nombre y un único país de registro.',
      'Calcula el cierre de ISBN y el de editorial.', 'Explica por qué cambiar el país de una editorial puede crear inconsistencias y propone una descomposición a 3FN.',
    ],
    normalization: { relation: 'Edición', attributes: 'isbn, titulo, editorial, nombre_editorial, pais',
      dependencies: 'isbn -> titulo, editorial\neditorial -> nombre_editorial, pais', atomic: true },
  },
  {
    id: 'normalize-licenses', name: 'Licencias de software', kind: 'normalization', difficulty: 'advanced', topics: ['normalization'],
    description: 'Dos identificadores alternativos y una dependencia redundante.',
    statement: [
      'La empresa identifica cada licencia por su número de serie o su código interno.', 'Cualquiera de los dos identificadores determina el producto. Cada producto determina el fabricante.',
      'El listado incluye también la dependencia directa entre número de serie y fabricante.', 'Encuentra ambas claves candidatas y decide si la dependencia directa debe quedar en la cobertura mínima.',
    ],
    normalization: { relation: 'Licencia', attributes: 'serie, codigo, producto, fabricante',
      dependencies: 'serie -> codigo, producto\ncodigo -> serie, producto\nproducto -> fabricante\nserie -> fabricante', atomic: true },
  },
  {
    id: 'normalize-sensors', name: 'Lecturas de sensores', kind: 'normalization', difficulty: 'advanced', topics: ['normalization'],
    description: 'Lecturas identificadas por sensor e instante con dos dependencias transitivas.',
    statement: [
      'Cada sensor toma una única lectura por instante.', 'El sensor determina su estación. Cada estación pertenece a una zona y cada zona determina su responsable.',
      'La pareja sensor e instante determina la medida.', 'Calcula una cobertura mínima, identifica los incumplimientos y justifica cómo se recupera el responsable de cada lectura.',
    ],
    normalization: { relation: 'Lectura', attributes: 'sensor, instante, medida, estacion, zona, responsable',
      dependencies: 'sensor, instante -> medida\nsensor -> estacion\nestacion -> zona\nzona -> responsable', atomic: true },
  },
]

const statementVariants: Array<Omit<Practice, 'kind'>> = [
  {
    id: 'plant-nursery', name: 'Vivero municipal', difficulty: 'basic', topics: ['relations', 'attributes'],
    description: 'Plantas en bancales con ubicación opcional.',
    statement: [
      'Un vivero quiere localizar sus plantas y consultar cuáles siguen pendientes de ubicación.',
      'Cada planta tiene código, especie y fecha de entrada. Cada bancal tiene número y capacidad.',
      'Un bancal aloja varias plantas. Una planta se ubica en un solo bancal o queda pendiente de asignación.',
      'Identifica las claves y explica qué cardinalidad representa una planta pendiente.',
    ],
    keywords: { entity: ['planta', 'plantas', 'bancal'], attribute: ['código', 'especie', 'fecha de entrada', 'número', 'capacidad'],
      relationship: ['aloja', 'se ubica'], rule: ['un solo bancal', 'pendiente de asignación'] },
  },
  {
    id: 'science-fair', name: 'Feria de ciencias', difficulty: 'intermediate', topics: ['relations', 'attributes'],
    description: 'Proyectos evaluados por varios jueces con una nota por evaluación.',
    statement: [
      'Una feria registra proyectos y jueces. Cada proyecto tiene código y título.',
      'Cada juez tiene identificador y nombre. Un juez evalúa varios proyectos y un proyecto puede recibir varias evaluaciones.',
      'Cada evaluación guarda una nota y una observación. En esta edición un juez solo evalúa una vez cada proyecto.',
      'Representa los datos de la evaluación y justifica dónde se guarda la nota.',
    ],
    keywords: { entity: ['proyecto', 'proyectos', 'juez', 'jueces'], attribute: ['código', 'título', 'identificador', 'nombre', 'nota', 'observación'],
      relationship: ['evalúa', 'evaluación', 'evaluaciones'], rule: ['solo evalúa una vez'] },
  },
  {
    id: 'trail-network', name: 'Red de senderos', difficulty: 'advanced', topics: ['reflexive', 'attributes'],
    description: 'Conexión reflexiva entre puntos del recorrido.',
    statement: [
      'Un parque transmite indicaciones para orientarse entre puntos de paso.',
      'Cada punto tiene código, nombre y altitud. Un punto conecta con varios puntos mediante un tramo.',
      'Cada tramo guarda distancia y dificultad. Para simplificar, se permite como máximo un tramo por pareja de origen y destino.',
      'Señala los roles de ambos extremos e indica qué información conservarías para distinguir los dos sentidos.',
    ],
    keywords: { entity: ['punto', 'puntos'], attribute: ['código', 'nombre', 'altitud', 'distancia', 'dificultad'],
      relationship: ['conecta', 'tramo'], rule: ['como máximo un tramo'] },
  },
  {
    id: 'archive-boxes', name: 'Archivo de expedientes', difficulty: 'intermediate', topics: ['weak', 'relations'],
    description: 'Documentos numerados dentro de un expediente.',
    statement: [
      'Un archivo digitaliza expedientes. Cada expediente tiene código, asunto y fecha de apertura.',
      'Cada documento pertenece a un expediente y conserva título y número de orden.',
      'El número de orden solo identifica al documento dentro de su expediente. Un expediente puede estar vacío o contener varios documentos.',
      'Explica cómo distinguir los dos documentos número 1 de expedientes diferentes.',
    ],
    keywords: { entity: ['expediente', 'expedientes'], weak: ['documento', 'documentos'], attribute: ['código', 'asunto', 'fecha de apertura', 'título', 'número de orden'],
      relationship: ['pertenece', 'contener'], rule: ['dentro de su expediente', 'puede estar vacío'] },
  },
  {
    id: 'clinical-staff', name: 'Personal de una clínica', difficulty: 'advanced', topics: ['hierarchy', 'attributes'],
    description: 'Una especialización total y disjunta del personal.',
    statement: [
      'Una clínica registra a cada profesional con identificador y nombre.',
      'Cada profesional se clasifica como médico o enfermero. En el sistema toda persona ocupa exactamente uno de esos puestos.',
      'De cada médico se registra su especialidad. De cada enfermero se guarda el turno habitual.',
      'Identifica el supertipo, los subtipos y las restricciones de la jerarquía.',
    ],
    keywords: { entity: ['profesional'], attribute: ['identificador', 'nombre', 'especialidad', 'turno habitual'],
      relationship: ['se clasifica'], hierarchy: ['médico', 'enfermero', 'supertipo', 'subtipos'], rule: ['exactamente uno'] },
  },
]

export const practiceExamples: readonly GalleryExample[] = [
  practice({
    id: 'reverse-cycling', name: 'Taller de bicicletas desde SQL', kind: 'reverse', difficulty: 'basic', topics: ['sql', 'relations'],
    description: 'DDL para inferir clientes, bicicletas y revisiones con sus referencias.',
    statement: [
      'Un taller conserva los datos de sus clientes y de las bicicletas que llevan a revisar.',
      'El fichero SQL define las tablas y sus claves. A partir de esas definiciones, anota las entidades y los atributos que esperas encontrar.',
      'Previsualiza e importa el script desde Ingeniería inversa. Justifica qué extremo puede repetirse en cada relación y compara el diagrama con tu propuesta.',
      'Comprueba si se puede dar de alta a un cliente sin bicicleta y si es posible registrar una revisión sin bicicleta.',
    ],
    sql: `
CREATE TABLE cliente (id_cliente INT PRIMARY KEY, nombre VARCHAR(80) NOT NULL);
CREATE TABLE bicicleta (
  id_bicicleta INT PRIMARY KEY, modelo VARCHAR(80) NOT NULL,
  id_cliente INT NOT NULL,
  CONSTRAINT fk_bicicleta_cliente FOREIGN KEY (id_cliente) REFERENCES cliente(id_cliente)
);
CREATE TABLE revision (
  id_revision INT PRIMARY KEY, fecha DATE NOT NULL, id_bicicleta INT NOT NULL,
  CONSTRAINT fk_revision_bicicleta FOREIGN KEY (id_bicicleta) REFERENCES bicicleta(id_bicicleta)
);`,
  }),
  practice({
    id: 'reverse-theatre', name: 'Reparto teatral desde SQL', kind: 'reverse', difficulty: 'intermediate', topics: ['sql', 'relations', 'attributes'],
    description: 'Un reparto con clave compuesta y un papel por intérprete y función.',
    statement: [
      'Una compañía usa un esquema SQL para registrar intérpretes y funciones.',
      'Examina las claves primarias y foráneas. Decide si la tabla reparto describe un objeto independiente o si representa una asociación.',
      'Importa el script y comprueba qué sucede con el papel en el modelo ER. Compara los nombres y los extremos obtenidos con los que propondrías.',
      'Explica por qué, con este esquema, un intérprete ocupa como máximo una fila en el reparto de cada función.',
    ],
    sql: `
CREATE TABLE interprete (id_interprete INT PRIMARY KEY, nombre VARCHAR(80) NOT NULL);
CREATE TABLE funcion (id_funcion INT PRIMARY KEY, titulo VARCHAR(120) NOT NULL, fecha DATE NOT NULL);
CREATE TABLE reparto (
  id_interprete INT NOT NULL, id_funcion INT NOT NULL, papel VARCHAR(80) NOT NULL,
  PRIMARY KEY (id_interprete, id_funcion),
  CONSTRAINT fk_reparto_interprete FOREIGN KEY (id_interprete) REFERENCES interprete(id_interprete),
  CONSTRAINT fk_reparto_funcion FOREIGN KEY (id_funcion) REFERENCES funcion(id_funcion)
);`,
  }),
  practice({
    id: 'normalize-workshops', name: 'Inscripciones a talleres', kind: 'normalization', difficulty: 'intermediate', topics: ['normalization', 'attributes'],
    description: 'Una relación de inscripciones con dependencias parciales y transitivas.',
    statement: [
      'Un centro registra una fila indivisible por inscripción de una persona en un taller.',
      'El identificador de socio determina su nombre. Cada taller tiene una sede asignada y cada sede tiene una dirección.',
      'La fecha de inscripción depende de la pareja socio y taller. Cada campo contiene un solo valor.',
      'Calcula la clave candidata, distingue las dependencias parciales y transitivas y propón una descomposición que alcance la tercera forma normal.',
    ],
    normalization: { relation: 'Inscripción', attributes: 'socio, taller, nombre_socio, sede, direccion, fecha',
      dependencies: 'socio -> nombre_socio\ntaller -> sede\nsede -> direccion\nsocio, taller -> fecha', atomic: true },
  }),
  practice({
    id: 'normalize-advising', name: 'Asignación de tutores', kind: 'normalization', difficulty: 'advanced', topics: ['normalization'],
    description: 'Claves candidatas solapadas para contrastar 3FN y BCNF.',
    statement: [
      'Un centro guarda el tutor asignado a cada alumno en cada materia. Cada fila contiene un alumno, una materia y un tutor.',
      'Cada pareja de alumno y materia tiene un solo tutor. Cada tutor atiende una sola materia y puede atender a varios alumnos.',
      'Los identificadores son atómicos. A partir de las reglas, halla todas las claves candidatas y los atributos primos.',
      'Comprueba si 3FN y BCNF dan el mismo resultado. Explica qué regla deberías revisar si descompones la relación por tutor y materia.',
    ],
    normalization: { relation: 'Tutoría', attributes: 'alumno, materia, tutor',
      dependencies: 'alumno, materia -> tutor\ntutor -> materia', atomic: true },
  }),
  practice({
    id: 'statement-reading', name: 'Clubes de lectura', kind: 'statement', difficulty: 'basic', topics: ['relations', 'attributes'],
    description: 'Enunciado sin resaltados para detectar elementos desde cero.', statement: reading,
  }),
  practice({
    id: 'annotated-reading', name: 'Clubes de lectura con pistas', kind: 'annotated', difficulty: 'basic', topics: ['relations', 'attributes'],
    description: 'El mismo enunciado con entidades, atributos y relaciones resaltados.', statement: reading,
  }),
  ...reversePractices.map(practice),
  ...normalizationPractices.map(practice),
  ...statementVariants.flatMap((entry) => [
    practice({ ...entry, id: 'statement-' + entry.id, kind: 'statement' }),
    practice({ ...entry, id: 'annotated-' + entry.id, name: entry.name + ' con pistas', kind: 'annotated' }),
  ]),
]
