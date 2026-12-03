import type { GalleryExample } from './examples'
import type { NormalizationExercise } from './normalization'
import { highlightExampleStatement } from './problemAnnotations'
import { createProject } from './project'

type PracticeKind = 'reverse' | 'normalization' | 'statement' | 'annotated'
type Practice = Omit<GalleryExample, 'create' | 'kind'> & {
  kind: PracticeKind
  statement: string[]
  sql?: string
  normalization?: NormalizationExercise
}

function practice({ statement, sql, normalization, ...entry }: Practice): GalleryExample {
  return { ...entry, create() {
    const project = createProject(entry.name)
    const description = statement.join('\n\n')
    Object.assign(project.project, { description, exerciseKind: entry.kind })
    if (sql !== undefined) project.project.reverseSql = sql.trim()
    if (normalization) project.normalization = { ...normalization, description }
    if (entry.kind === 'annotated') highlightExampleStatement(project, {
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
]
