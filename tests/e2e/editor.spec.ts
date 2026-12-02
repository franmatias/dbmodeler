
import { expect, test } from '@playwright/test'
import { resolve } from 'node:path'
import { readFile } from 'node:fs/promises'

test.beforeEach(async ({ page }) => {
  if (process.env.DBMODELER_E2E_DIST !== '1') return
  await page.route('http://127.0.0.1:4173/dbmodeler/**', async (route) => {
    const url = new URL(route.request().url())
    const target = url.pathname.slice('/dbmodeler/'.length) || 'index.html'
    if (target !== 'index.html' && !/^assets\/[\w.-]+\.(?:js|css)$/.test(target)) {
      await route.fulfill({ status: 404 })
      return
    }
    await route.fulfill({ path: resolve('dist', target) })
  })
})

test('crea y restaura un diagrama Chen, con intercambio JSON', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Nuevo proyecto' }).click()
  await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Prueba de aula')
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await page.getByRole('button', { name: 'Crear entidad', exact: true }).click()

  const name = page.getByRole('textbox', { name: 'Nombre', exact: true })
  await name.fill('Cliente')
  await name.press('Enter')
  await page.getByRole('button', { name: 'Añadir atributo' }).click()
  const attribute = page.getByRole('textbox', { name: 'Nombre del atributo' })
  await attribute.fill('id_cliente')
  await attribute.press('Tab')
  await page.getByRole('checkbox', { name: 'Clave', exact: true }).check()
  await expect(page.getByRole('button', { name: 'Atributo id_cliente', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Añadir entidad' }).click()
  await name.fill('Pedido')
  await name.press('Enter')
  await page.getByRole('switch', { name: 'Conectar' }).check()
  await page.getByRole('button', { name: 'Entidad Cliente' }).press('Enter')
  await page.getByRole('button', { name: 'Entidad Pedido' }).press('Enter')
  await name.fill('realiza')
  await name.press('Enter')
  const relation = page.getByRole('button', { name: 'Relación realiza' })
  await expect(page.getByRole('switch', { name: 'Conectar' })).not.toBeChecked()
  await expect(page.locator('.chen-edge line')).toHaveCount(2)
  await relation.focus()
  await relation.press('Enter')
  await relation.press('ArrowDown')
  await relation.press('Delete')
  await expect(relation).toHaveCount(0)
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(relation).toBeVisible()
  await page.getByRole('combobox', { name: 'Tema de la interfaz' }).selectOption('dark')
  await expect(page.locator('html')).toHaveClass('dark')
  await expect(page.getByRole('status').filter({ hasText: /^Guardado$/ })).toBeVisible()
  await page.reload()
  await expect(relation).toBeVisible()
  await expect(page.locator('html')).toHaveClass('dark')

  const ready = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportar JSON' }).click()
  const exported = await ready
  expect(exported.suggestedFilename()).toBe('Prueba de aula.dbm.json')
  await page.getByRole('link', { name: 'Mis proyectos' }).click()
  await page.locator('input[type="file"]').setInputFiles((await exported.path())!)
  await page.getByRole('button', { name: 'Importar como copia' }).click()
  await expect(page.getByRole('heading', { name: 'Prueba de aula (copia)' })).toBeVisible()
  await expect(relation).toBeVisible()
})

test('abre el ejemplo y permite editar con el ratón', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Abrir ejemplo', exact: true }).click()
  await page.getByRole('button', { name: 'Entidad Cliente' }).dblclick()
  const name = page.getByRole('textbox', { name: 'Nombre', exact: true })
  await expect(name).toBeFocused()
  await name.fill('Comprador')
  await name.press('Enter')
  const node = page.getByRole('button', { name: 'Entidad Comprador' })
  const before = await node.getAttribute('transform')
  const box = (await node.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 30, { steps: 4 })
  await page.mouse.up()
  await expect(node).not.toHaveAttribute('transform', before ?? '')
  await page.getByRole('link', { name: 'Mis proyectos' }).click()
  await page.getByRole('button', { name: 'Duplicar', exact: true }).click()
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Clientes y pedidos (copia)' })).toBeVisible()
  await expect(node).toBeVisible()
})

test('guarda atributos arrastrados, etiquetas y especializaciones', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Abrir ejemplo', exact: true }).click()
  const attr = page.getByRole('button', { name: 'Atributo id_cliente', exact: true })
  const original = (await attr.getAttribute('transform'))!
  const box = (await attr.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 15, y + 42, { steps: 4 })
  await page.mouse.up()
  const moved = (await attr.getAttribute('transform'))!
  expect(moved).not.toBe(original)
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(attr).toHaveAttribute('transform', original)
  await page.getByRole('button', { name: 'Rehacer' }).click()
  await expect(attr).toHaveAttribute('transform', moved)

  await page.getByRole('button', { name: 'Añadir etiqueta' }).click()
  const text = page.getByRole('textbox', { name: 'Texto de la etiqueta' })
  await text.fill('Gestión de clientes')
  await text.press('Enter')
  const note = page.getByRole('button', { name: 'Etiqueta Gestión de clientes' })
  await expect(note).toBeVisible()
  await page.getByRole('button', { name: 'Borrar selección' }).click()
  await expect(note).toHaveCount(0)
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(note).toBeVisible()

  await page.getByRole('button', { name: 'Entidad Cliente' }).press('Enter')
  await page.getByLabel('Tipo de entidad').selectOption('supertype')
  await page.getByRole('combobox', { name: 'Especialización', exact: true }).selectOption('overlapping')
  await page.getByLabel('Especialización total').check()
  await page.getByRole('button', { name: 'Añadir subtipo' }).click()
  const name = page.getByRole('textbox', { name: 'Nombre', exact: true })
  await name.fill('Cliente empresa')
  await name.press('Enter')
  await expect(page.locator('.chen-isa text')).toHaveText('o')
  await expect(page.locator('.chen-isa line')).toHaveCount(3)

  await page.getByRole('button', { name: 'Relación realiza' }).press('Enter')
  await page.getByRole('switch', { name: 'Restricciones exactas' }).check()
  const min = page.getByLabel('Cardinalidad mínima')
  const max = page.getByLabel('Cardinalidad máxima')
  await min.fill('2')
  await min.press('Tab')
  await max.fill('5')
  await max.press('Tab')
  await expect(page.locator('.chen-edge text').first()).toHaveText('(2, 5)')
  await expect(page.getByRole('status').filter({ hasText: /^Guardado$/ })).toBeVisible()
  await page.reload()
  await expect(attr).toHaveAttribute('transform', moved)
  await expect(note).toBeVisible()
  await expect(page.getByRole('button', { name: 'Entidad Cliente empresa' })).toBeVisible()
  await expect(page.locator('.chen-edge text').first()).toHaveText('(2, 5)')
})

test('ajusta, personaliza, exporta y restaura el ejemplo avanzado', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Abrir ejemplo avanzado' }).click()
  await expect(page.getByRole('heading', { name: 'Campus de formación' })).toBeVisible()
  const person = page.getByRole('button', { name: 'Entidad Persona', exact: true })
  const initialPosition = await person.getAttribute('transform')
  await expect(page.locator('.chen-isa text')).toHaveText(['o', 'd'])
  const canvas = page.getByRole('group', { name: 'Lienzo del diagrama Chen' })
  const scene = canvas.locator(':scope > g[transform]')
  await page.getByRole('button', { name: 'Desplazar lienzo' }).click()
  const originalView = await scene.getAttribute('transform')
  const box = (await person.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 95, y + 52, { steps: 4 })
  await page.mouse.up()
  await expect(scene).not.toHaveAttribute('transform', originalView!)
  await expect(person).toHaveAttribute('transform', initialPosition!)
  await page.getByRole('button', { name: 'Ajustar a pantalla' }).click()
  await expect(scene).toHaveAttribute('transform', originalView!)
  await page.getByRole('button', { name: 'Desplazar lienzo' }).click()

  await page.getByRole('button', { name: 'Ajustes del diagrama' }).click()
  const settings = page.getByRole('dialog', { name: 'Ajustes del diagrama' })
  await settings.getByLabel('Color de fondo').fill('#ffe4bb')
  await settings.getByLabel('Color de trazo').fill('#204060')
  await settings.getByRole('combobox', { name: 'Grosor del trazo' }).selectOption('bold')
  await settings.getByRole('combobox', { name: 'Estilo de las conexiones' }).selectOption('dashed')
  await settings.getByRole('button', { name: 'Aplicar' }).click()
  await expect(page.locator('.canvas')).toHaveCSS('background-color', 'rgb(255, 228, 187)')
  await expect(person.locator('.symbol')).toHaveCSS('stroke', 'rgb(32, 64, 96)')
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Restaurar', exact: true })).toBeEnabled()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Descargar imagen' }).click()
  const png = await download
  expect(png.suggestedFilename()).toBe('Campus de formación.png')
  const bytes = await readFile((await png.path())!)
  expect(bytes.subarray(1, 4).toString()).toBe('PNG')
  expect(bytes.readUInt32BE(16)).toBeGreaterThan(1200)
  const pixels = await page.evaluate(async (data) => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + data
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const background = [...context.getImageData(0, 0, 1, 1).data]
    const colors = context.getImageData(0, 0, canvas.width, canvas.height).data
    const painted = colors.some((value, index) => value !== background[index % 4])
    return { background, painted }
  }, bytes.toString('base64'))
  expect(pixels).toEqual({ background: [255, 228, 187, 255], painted: true })

  await page.getByRole('button', { name: 'Organizar' }).click()
  await expect(person).not.toHaveAttribute('transform', initialPosition!)
  await expect(page.locator('.chen-edge path')).toHaveCount(14)
  await expect(page.getByRole('status').filter({ hasText: /^Guardado$/ })).toBeVisible()
  await page.reload()
  await expect(page.locator('.chen-edge path')).toHaveCount(14)
  await page.getByRole('button', { name: 'Restaurar', exact: true }).click()
  await page.getByRole('button', { name: 'Restaurar guardado' }).click()
  await expect(person).toHaveAttribute('transform', initialPosition!)
  await expect(page.locator('.canvas')).toHaveCSS('background-color', 'rgb(255, 228, 187)')
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(person).not.toHaveAttribute('transform', initialPosition!)
})

test('crea tablas, valida claves y elimina dependencias en la vista relacional', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Abrir ejemplo', exact: true }).click()
  await page.getByRole('link', { name: 'Relacional', exact: true }).click()
  const input = page.getByRole('textbox', { name: 'Nombre de tabla' })
  const renameTable = async (name: string) => {
    await page.getByRole('button', { name: 'Añadir tabla' }).click()
    await input.fill(name)
    await input.press('Tab')
  }
  await renameTable('cliente')
  await page.getByRole('button', { name: 'Añadir columna' }).click()
  const column = page.getByRole('textbox', { name: 'Nombre de columna 2' })
  await column.fill('codigo')
  await column.press('Tab')
  await page.getByRole('checkbox', { name: 'Clave primaria codigo' }).check()
  await renameTable('pedido')
  await page.getByRole('button', { name: 'Añadir columna' }).click()
  await column.fill('cliente_codigo')
  await column.press('Tab')
  await page.getByRole('button', { name: 'Añadir clave foránea' }).click()
  const dialog = page.getByRole('dialog', { name: 'Añadir clave foránea' })
  await expect(dialog.getByRole('combobox', { name: 'Clave de destino' })).toContainText('id, codigo')
  await dialog.getByRole('combobox', { name: 'Columna de origen para id', exact: true }).selectOption({ label: 'cliente_codigo · VARCHAR(255)' })
  await dialog.getByRole('combobox', { name: 'Columna de origen para codigo', exact: true }).selectOption({ label: 'id · INTEGER' })
  await dialog.getByRole('button', { name: 'Guardar clave' }).click()
  await expect(dialog.getByRole('alert')).toContainText('tipos y parámetros')
  await dialog.getByRole('combobox', { name: 'Columna de origen para id', exact: true }).selectOption({ label: 'id · INTEGER' })
  await dialog.getByRole('combobox', { name: 'Columna de origen para codigo', exact: true }).selectOption({ label: 'cliente_codigo · VARCHAR(255)' })
  await dialog.getByRole('combobox', { name: 'ON UPDATE' }).selectOption('CASCADE')
  await dialog.getByRole('button', { name: 'Guardar clave' }).click()
  await expect(page.getByText('(id, cliente_codigo) → cliente (id, codigo)')).toBeVisible()
  await page.getByRole('button', { name: 'Subir cliente_codigo' }).click()
  await expect(page.getByRole('textbox', { name: 'Nombre de columna 1' })).toHaveValue('cliente_codigo')
  await expect(page.getByRole('status').filter({ hasText: /^Guardado$/ })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'pedido', exact: true }).click()
  await expect(page.getByText('ON DELETE NO ACTION · ON UPDATE CASCADE')).toBeVisible()
  await page.getByRole('button', { name: 'cliente', exact: true }).click()
  await page.getByRole('button', { name: 'Eliminar columna codigo' }).click()
  const removal = page.getByRole('dialog', { name: 'Eliminar columna' })
  await expect(removal).toContainText('claves foráneas afectadas (1)')
  await removal.getByRole('button', { name: 'Eliminar', exact: true }).click()
  await page.getByRole('button', { name: 'pedido', exact: true }).click()
  await expect(page.getByText('Esta tabla aún no tiene claves foráneas.')).toBeVisible()
})

test.describe('pantalla táctil', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('mantiene visible una entidad recién creada', async ({ page }) => {
    await page.goto('./')
    await page.getByRole('button', { name: 'Nuevo proyecto' }).tap()
    await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Desde el móvil')
    await page.getByRole('button', { name: 'Guardar', exact: true }).tap()
    await page.getByRole('button', { name: 'Crear entidad', exact: true }).tap()
    await expect(page.getByRole('button', { name: 'Entidad Entidad 1', exact: true })).toBeInViewport()
  })
})
