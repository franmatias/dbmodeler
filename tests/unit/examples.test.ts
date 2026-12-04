import { DatabaseSync } from 'node:sqlite'
import { expect, it } from 'vitest'
import { difficultyLabels, examples } from '../../src/domain/model/examples'
import { advancedExample } from '../../src/domain/model/advancedExample'
import { exampleProject, parseProject } from '../../src/domain/model/project'
import { inspectSql } from '../../src/domain/model/reverseSql'
import { analyzeNormalization } from '../../src/domain/model/normalization'
import { everydayExamples } from '../../src/domain/model/everydayExamples'
import { ecommerceExample } from '../../src/domain/model/ecommerceExample'
import { themeExamples } from '../../src/domain/model/themeExamples'
import { generateSql } from '../../src/domain/model/sql'
import { sqlDialects } from '../../src/domain/model/sqlDialects'

it('abre cada ejemplo con nuevos identificadores y modelos válidos', () => {
  expect(examples).toHaveLength(76)
  expect(new Set(examples.map(({ id }) => id)).size).toBe(examples.length)
  expect(Object.fromEntries(['model', 'reverse', 'normalization', 'statement', 'annotated'].map((kind) =>
    [kind, examples.filter((example) => (example.kind ?? 'model') === kind).length],
  ))).toEqual({ model: 50, reverse: 7, normalization: 7, statement: 6, annotated: 6 })
  expect(new Set(examples.map(({ difficulty }) => difficulty))).toEqual(new Set(Object.keys(difficultyLabels)))
  for (const project of [exampleProject(), advancedExample(), ...examples.filter(({ kind }) => !kind || kind === 'annotated').map((example) => example.create())]) {
    expect(project.project.description?.split('\n\n').length).toBeGreaterThanOrEqual(4)
    const saved = parseProject(JSON.stringify(project))
    expect(saved.project.descriptionHtml).toContain('<mark data-annotation=')
    expect(saved.project.descriptionHtml).toContain('background-color:')
  }
  for (const example of examples) {
    const first = parseProject(JSON.stringify(example.create()))
    const second = parseProject(JSON.stringify(example.create()))
    expect(first.project.id).not.toBe(second.project.id)
    if (example.kind && example.kind !== 'model') {
      expect(first.project.exerciseKind).toBe(example.kind)
      expect(first.project.description?.split('\n\n')).toHaveLength(4)
      expect(first.models.er.entities).toEqual([])
      expect(first.models.relational).toBeUndefined()
      if (example.kind === 'reverse') {
        expect(inspectSql(first.project.reverseSql ?? '').errors).toEqual([])
      } else if (example.kind === 'normalization') {
        expect(analyzeNormalization(first.normalization!).keys.length).toBeGreaterThan(0)
      } else if (example.kind === 'statement') expect(first.project.descriptionHtml).toBeUndefined()
      continue
    }
    expect(first.models.er.entities[0].id).not.toBe(second.models.er.entities[0].id)
    if (!['orders', 'campus'].includes(example.id)) expect(first.models.relational?.tables.length).toBeGreaterThanOrEqual(2)
    if (example.id === 'sales') {
      const fact = first.models.relational?.tables.find(({ name }) => name === 'venta')
      expect(fact?.foreignKeys).toHaveLength(4)
      expect(first.relationalLayout?.positions).toHaveLength(5)
    }
  }
})

it('genera DDL para los casos nuevos, con diagramas en los enunciados ilustrados', () => {
  expect(themeExamples).toHaveLength(20)
  expect(new Set(themeExamples.map(({ difficulty }) => difficulty))).toEqual(new Set(Object.keys(difficultyLabels)))
  expect(everydayExamples.map(({ difficulty }) => difficulty)).toEqual([
    ...Array(5).fill('intermediate'), ...Array(5).fill('advanced'),
  ])
  for (const example of [...themeExamples, ...everydayExamples, ecommerceExample]) {
    const project = parseProject(JSON.stringify(example.create()))
    const model = project.models.relational!
    expect(model.tables.some(({ foreignKeys }) => foreignKeys.length > 0), example.id).toBe(true)
    if (everydayExamples.includes(example)) {
      expect(project.project.descriptionHtml, example.id).toMatch(/<img src="data:image\/png;base64,[\w+/]+=*" alt="[^"]+"/)
    }
    for (const dialect of sqlDialects) {
      const { sql, errors } = generateSql(model, dialect)
      expect(errors, example.id + ' / ' + dialect).toEqual([])
      if (dialect === 'sqlite') {
        const db = new DatabaseSync(':memory:')
        try { expect(() => db.exec(sql), example.id).not.toThrow() } finally { db.close() }
      }
    }
  }
})

it('el ejemplo de ventas conserva precios y restringe direcciones, carritos, pagos y cupones', () => {
  const project = parseProject(JSON.stringify(ecommerceExample.create()))
  const db = new DatabaseSync(':memory:')
  try {
    db.exec(generateSql(project.models.relational!, 'sqlite').sql)
    db.exec(`
      INSERT INTO cliente (id, nombre, apellidos, telefono, correo_electronico)
      VALUES (1, 'Ana', 'Ríos', '600000001', 'ana@example.test'),
             (2, 'Luis', 'Ríos', '600000002', 'luis@example.test');
      INSERT INTO direccion (id, cliente_id, destinatario, calle_y_numero, codigo_postal, localidad, pais, tipo_de_direccion)
      VALUES (10, 1, 'Ana', 'Calle A 1', '18001', 'Granada', 'España', 'mixta'),
             (20, 2, 'Luis', 'Calle B 2', '18001', 'Granada', 'España', 'envio');
      INSERT INTO carrito (id, cliente_id) VALUES (10, 1);
      INSERT INTO direccion_predeterminada (id, cliente_id, direccion_id) VALUES (1, 1, 10);
      INSERT INTO categoria (id, nombre) VALUES (1, 'Libros');
      INSERT INTO producto (id, categoria_id, nombre, descripcion, precio_actual, stock_disponible)
      VALUES (1, 1, 'Álbum', 'Ilustrado', 20, 5);
      INSERT INTO pedido (id, cliente_id, direccion_id, fecha_de_creacion, domicilio_de_envio, gastos_de_envio,
        descuento_aplicado, total_exigible, estado_actual)
      VALUES (1, 1, 10, '2026-12-04', 'Calle A 1', 5, 4, 41, 'pendiente_de_pago'),
             (2, 1, 10, '2026-12-04', 'Calle A 1', 0, 0, 0, 'pendiente_de_pago');
      INSERT INTO linea_de_pedido (pedido_id, producto_id, cantidad, precio_unitario_de_venta) VALUES (1, 1, 2, 20);
      INSERT INTO intento_de_pago (id, pedido_id, referencia_de_transaccion, metodo_de_pago, importe, fecha_de_intento, resultado)
      VALUES (1, 1, 'pasarela-1', 'tarjeta', 41, '2026-12-04', 'aprobado'),
             (2, 2, 'pasarela-2', 'tarjeta', 0, '2026-12-04', 'pendiente');
      INSERT INTO confirmacion_de_pago (id, pedido_id, intento_de_pago_id, fecha_de_confirmacion)
      VALUES (1, 1, 1, '2026-12-04');
      INSERT INTO cupon (id, codigo, tipo_de_descuento, valor_del_descuento, caducidad, limite_de_usos)
      VALUES (1, 'LECTURA10', 'porcentaje', 10, '2026-12-31', 100);
      INSERT INTO aplicacion_de_cupon (id, cliente_id, pedido_id, cupon_id) VALUES (1, 1, 1, 1);
      UPDATE producto SET precio_actual = 25 WHERE id = 1;
    `)
    expect(db.prepare('SELECT precio_unitario_de_venta FROM linea_de_pedido WHERE pedido_id = 1').get()).toEqual({ precio_unitario_de_venta: 20 })
    expect(() => db.exec('INSERT INTO carrito (id, cliente_id) VALUES (11, 1)')).toThrow('UNIQUE')
    expect(() => db.exec('UPDATE pedido SET direccion_id = 20 WHERE id = 1')).toThrow('FOREIGN KEY')
    expect(() => db.exec('UPDATE direccion_predeterminada SET direccion_id = 20 WHERE id = 1')).toThrow('FOREIGN KEY')
    expect(() => db.exec('UPDATE confirmacion_de_pago SET intento_de_pago_id = 2 WHERE id = 1')).toThrow('FOREIGN KEY')
    expect(() => db.exec('INSERT INTO confirmacion_de_pago (id, pedido_id, intento_de_pago_id, fecha_de_confirmacion) VALUES (2, 1, 1, CURRENT_DATE)')).toThrow('UNIQUE')
    expect(() => db.exec('INSERT INTO aplicacion_de_cupon (id, cliente_id, pedido_id, cupon_id) VALUES (2, 1, 2, 1)')).toThrow('UNIQUE')
    expect(() => db.exec('UPDATE aplicacion_de_cupon SET cliente_id = 2 WHERE id = 1')).toThrow('FOREIGN KEY')
    expect(() => db.exec('UPDATE producto SET stock_disponible = -1 WHERE id = 1')).toThrow('CHECK')
    expect(() => db.exec('UPDATE cupon SET valor_del_descuento = 101 WHERE id = 1')).toThrow('CHECK')
  } finally { db.close() }
})
