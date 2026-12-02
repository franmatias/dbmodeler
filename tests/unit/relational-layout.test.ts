import { expect, it } from 'vitest'
import { advancedExample } from '../../src/domain/model/advancedExample'
import { convertEr } from '../../src/domain/model/convert'
import { HEADER, ROW, WIDTH } from '../../src/features/relational/geometry'
import { layoutRelational } from '../../src/features/relational/layout'

it('conecta los puertos de columnas de claves compuestas y reflexivas', async () => {
  const { model } = convertEr(advancedExample())
  const layout = await layoutRelational(model)
  expect(layout.tables).toHaveLength(model.tables.length)
  for (const table of model.tables) {
    const source = layout.tables.find(({ id }) => id === table.id)!
    for (const key of table.foreignKeys) {
      const target = layout.tables.find(({ id }) => id === key.refTable)!
      const targetTable = model.tables.find(({ id }) => id === key.refTable)!
      const links = layout.links.filter((link) => link.foreignKey === key.id)
      expect(links).toHaveLength(key.columns.length)
      for (const link of links) {
        const from = table.columns.findIndex(({ id }) => id === link.from)
        const to = targetTable.columns.findIndex(({ id }) => id === link.to)
        expect(link.path).toMatch(`M ${source.x + WIDTH} ${source.y + HEADER + ROW * (from + .5)} L `)
        expect(link.path.endsWith(`L ${target.x} ${target.y + HEADER + ROW * (to + .5)}`)).toBe(true)
      }
    }
  }
})
