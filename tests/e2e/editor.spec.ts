
import { expect, test } from '@playwright/test'
import { resolve } from 'node:path'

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
  await page.getByRole('button', { name: 'Crear relación' }).click()
  await page.getByRole('button', { name: 'Entidad Cliente' }).press('Enter')
  await page.getByRole('button', { name: 'Entidad Pedido' }).press('Enter')
  await name.fill('realiza')
  await name.press('Enter')
  const relation = page.getByRole('button', { name: 'Relación realiza' })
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
  await page.getByRole('button', { name: 'Abrir ejemplo' }).click()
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
