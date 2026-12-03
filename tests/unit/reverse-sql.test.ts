import { expect, it } from 'vitest'
import { advancedExample } from '../../src/domain/model/advancedExample'
import { convertEr } from '../../src/domain/model/convert'
import { inspectSql } from '../../src/domain/model/reverseSql'
import { generateSql } from '../../src/domain/model/sql'

it('reconstruye claves compuestas, índices y referencias hacia tablas posteriores', () => {
  const { model, errors, warnings } = inspectSql(`
    CREATE TABLE \`ejemplar\` (
      libro INT NOT NULL,
      numero INT NOT NULL,
      nota VARCHAR(100) DEFAULT 'nota; sin cambios',
      PRIMARY KEY (libro, numero)
    ) ENGINE=InnoDB;
    CREATE TABLE prestamo (
      id INT PRIMARY KEY AUTO_INCREMENT,
      libro INT NOT NULL,
      numero INT NOT NULL,
      CONSTRAINT fk_ejemplar FOREIGN KEY (libro, numero)
        REFERENCES ejemplar (libro, numero) ON DELETE CASCADE
    );
    CREATE TABLE libro (id INT PRIMARY KEY, codigo VARCHAR(10) UNIQUE);
    ALTER TABLE ejemplar ADD FOREIGN KEY (libro) REFERENCES libro(id) ON UPDATE CASCADE;
    CREATE INDEX idx_numero ON ejemplar (numero);
    INSERT INTO libro VALUES (10, 'A;B');
`)
  expect(errors).toEqual([])
  expect(warnings.join()).toContain('INSERT omitida')
  const [copy, loan, book] = model.tables
  expect(copy.primaryKey).toEqual(copy.columns.slice(0, 2).map(({ id }) => id))
  expect(copy.columns[2].default).toBe("'nota; sin cambios'")
  expect(copy.indexes[0].columns).toEqual([copy.columns[1].id])
  expect(copy.foreignKeys[0]).toMatchObject({ refTable: book.id, onUpdate: 'CASCADE' })
  expect(loan.foreignKeys[0]).toMatchObject({ refTable: copy.id, refColumns: copy.primaryKey, onDelete: 'CASCADE' })
  expect(loan.columns[0].autoIncrement).toBe(true)
})

it('omite rutinas con delimitador propio y avisa de destinos inválidos', () => {
  const dump = `DELIMITER $$
    CREATE PROCEDURE demostracion() BEGIN CREATE TABLE interna(id INT); END$$
    DELIMITER ;
    CREATE TABLE exterior (id INT PRIMARY KEY, ref INT REFERENCES ausente(id));`
  const result = inspectSql(dump)
  expect(result.model.tables.map(({ name }) => name)).toEqual(['exterior'])
  expect(result.warnings[0]).toContain('CREATE PROCEDURE omitida')
  expect(result.errors.join()).toContain('tabla no declarada')
  expect(inspectSql('CREATE TABLE x (nombre VARCHAR(20) DEFAULT \'sin cierre)').errors.join()).toContain('sin cerrar')
})

it('puede volver a leer el SQL estructural generado por la aplicación', () => {
  const { model } = convertEr(advancedExample())
  for (const dialect of ['mysql', 'postgres', 'sqlite'] as const) {
    const ddl = generateSql(model, dialect)
    expect(ddl.errors).toEqual([])
    const result = inspectSql(ddl.sql)
    expect(result.errors).toEqual([])
    expect(result.model.tables).toHaveLength(model.tables.length)
    expect(result.model.tables.reduce((total, table) => total + table.foreignKeys.length, 0))
      .toBe(model.tables.reduce((total, table) => total + table.foreignKeys.length, 0))
  }
})
