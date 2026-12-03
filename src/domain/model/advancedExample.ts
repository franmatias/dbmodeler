import { createAttribute, createProject, newId, type Attribute, type Entity, type Relationship, type RelationshipEnd } from './project'
import { highlightExampleStatement } from './problemAnnotations'

export function advancedExample() {
  const project = createProject('Campus de formación')
  const { entities, relationships } = project.models.er
  const diagram = project.diagrams[0]
  project.project.description = [
    'Un campus quiere gestionar las personas que participan en sus programas, la oferta de módulos y las sesiones de cada edición. Debe poder consultar quién estudia o trabaja en el centro, qué módulos incluye cada programa y cómo se organiza cada edición.',
    'Personas y especializaciones. Cada persona tiene un identificador, un correo único, fecha de nacimiento y una dirección compuesta por calle y código postal. Puede registrar cero o varios teléfonos. La edad se obtiene a partir del nacimiento. Una persona puede ser estudiante, miembro del personal, ambas cosas o ninguna. Del estudiante se registra si tiene beca y del personal su fecha de alta. Todo miembro del personal pertenece exactamente a una de dos categorías. De los docentes se registra la especialidad y del personal de administración se puede registrar el turno.',
    'Oferta formativa. Cada programa tiene identificador y título único. Cada módulo tiene identificador y una duración en horas. Un programa incluye entre dos y ocho módulos y cada módulo pertenece al menos a un programa. Un módulo puede exigir varios módulos previos y ser requisito de varios posteriores. Distingue los papeles de requerido y posterior.',
    'Ediciones e inscripciones. Un programa puede tener varias ediciones, o ninguna. El año y la convocatoria identifican una edición dentro de su programa. Así, dos programas pueden tener una primera convocatoria en el mismo año. Un estudiante puede inscribirse en varias ediciones y una edición admite a varios estudiantes. Cada inscripción registra su fecha y, cuando se evalúa, su calificación.',
    'Sesiones y aulas. Cada edición programa al menos una sesión. Cada sesión pertenece a una única edición y tiene identificador propio y hora de inicio. Cada sesión la imparte al menos un docente, y cada docente imparte al menos una sesión. Se registra el aforo de cada aula. Una sesión puede quedar sin aula hasta que se reserve una; un aula puede alojar distintas sesiones en momentos diferentes.',
    'Actividades. Distingue las dos jerarquías y justifica sus restricciones. Localiza la clave parcial de Edición y la restricción exacta del itinerario. Representa los papeles del prerrequisito, los datos de inscripción y los atributos compuesto, multivaluado y derivado. Al convertir a tablas, identifica qué reglas quedan pendientes de comprobar.',
  ].join('\n\n')

  highlightExampleStatement(project, {
    entity: ['persona', 'personas', 'programa', 'programas', 'módulo', 'módulos', 'sesión', 'sesiones', 'aula', 'aulas'],
    weak: ['edición', 'ediciones'],
    attribute: ['identificador', 'correo', 'fecha de nacimiento', 'dirección', 'teléfonos', 'año', 'convocatoria', 'calificación', 'aforo'],
    relationship: ['incluye', 'inscripción', 'prerrequisito', 'imparte'],
    hierarchy: ['especializaciones', 'estudiante', 'estudiantes', 'personal', 'docente', 'docentes', 'administración', 'jerarquías'],
    rule: ['cero o varios', 'entre dos y ocho', 'ambas cosas o ninguna', 'exactamente a una', 'al menos'],
  })

  function attribute(name: string, patch: Partial<Attribute> = {}) {
    return { ...createAttribute(name), ...patch }
  }
  function key(name: string) { return attribute(name, { isKey: true, dataType: 'integer' }) }
  function entity(name: string, x: number, y: number, attributes: Attribute[] = [], weak = false) {
    const item: Entity = { id: newId(), name, attributes, weak }
    entities.push(item)
    diagram.nodes.push({ elementId: item.id, x, y })
    return item
  }
  function end(entity: Entity, role: string, min: number, max: RelationshipEnd['max']): RelationshipEnd {
    return { entityId: entity.id, role, min, max }
  }
  function relation(name: string, x: number, y: number, ends: Relationship['ends'], attributes: Attribute[] = [], identifying = false) {
    const item: Relationship = { id: newId(), name, attributes, ends, identifying }
    relationships.push(item)
    diagram.nodes.push({ elementId: item.id, x, y })
    return item
  }
  function note(text: string, x: number, y: number) {
    (diagram.notes ??= []).push({ id: newId(), text, x, y })
  }
  const person = entity('Persona', 620, 340, [
    key('id_persona'),
    attribute('correo', { isUnique: true }),
    attribute('teléfono', { isMultivalued: true, isOptional: true }),
    attribute('dirección', { kind: 'composite', children: [attribute('calle'), attribute('código postal')] }),
    attribute('nacimiento', { dataType: 'date' }),
    attribute('edad', { kind: 'derived', dataType: 'integer' }),
  ])
  const student = entity('Estudiante', 290, 665, [attribute('beca', { dataType: 'boolean' })])
  const employee = entity('Personal', 935, 665, [attribute('fecha de alta', { dataType: 'date' })])
  const instructor = entity('Docente', 710, 1010, [attribute('especialidad')])
  const administrator = entity('Administración', 1160, 1010, [attribute('turno', { isOptional: true })])
  person.specialization = { kind: 'overlapping', total: false, subtypes: [student.id, employee.id] }
  employee.specialization = { kind: 'disjoint', total: true, subtypes: [instructor.id, administrator.id] }

  const program = entity('Programa', 1860, 340, [key('id_programa'), attribute('título', { isUnique: true })])
  const module = entity('Módulo', 2490, 340, [key('id_módulo'), attribute('horas', { dataType: 'integer' })])
  const edition = entity('Edición anual', 1860, 690, [
    attribute('año', { dataType: 'integer', isKey: true }),
    attribute('convocatoria', { dataType: 'integer', isKey: true }),
  ], true)
  const room = entity('Aula', 2490, 850, [key('id_aula'), attribute('aforo', { dataType: 'integer' })])
  const session = entity('Sesión', 1860, 1050, [key('id_sesión'), attribute('inicio', { dataType: 'datetime' })])
  edition.identifyingRelationshipId = relation('identifica', 1860, 515, [
    end(program, 'programa', 0, 'N'), end(edition, 'edición', 1, 1),
  ], [], true).id
  relation('incluye', 2175, 340, [end(program, 'itinerario', 2, 8), end(module, 'módulo', 1, 'N')]).exactConstraints = true
  relation('inscripción', 1250, 535, [end(student, 'estudiante', 0, 'N'), end(edition, 'edición', 0, 'N')], [
    attribute('fecha de matrícula', { dataType: 'date' }),
    attribute('calificación', { dataType: 'decimal', isOptional: true }),
  ])
  relation('programa sesión', 1860, 870, [end(edition, '', 1, 'N'), end(session, '', 1, 1)])
  relation('imparte', 1420, 1070, [end(instructor, 'docente', 0, 'N'), end(session, '', 1, 'N')])
  relation('reserva', 2210, 1050, [end(session, '', 0, 1), end(room, '', 0, 'N')])
  relation('prerrequisito', 2790, 435, [end(module, 'requerido', 0, 'N'), end(module, 'posterior', 0, 'N')])

  note('PERSONAL Y ESTUDIANTES', 220, 115)
  note('OFERTA FORMATIVA', 2010, 115)
  note('d: disjunta  ·  o: solapada', 1040, 370)
  note('Edición débil con clave parcial compuesta', 2250, 660)
  return project
}
