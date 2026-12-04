import { date, decimal, link, text } from './exampleBuilder'
import type { GalleryExample } from './examples'
import type { Table } from './relational'
import { integer, junction, many, record, solved, stamp } from './solvedExample'

const example = solved({
  id: 'online-sales',
  name: 'Sistema de Ventas Online (E-commerce)',
  difficulty: 'advanced',
  topics: ['relations', 'attributes', 'sql'],
  description: 'Catálogo, carrito único, pedidos con precios históricos, intentos de pago y cupones con cupo.',
  statement: [
    'El catálogo registra un Producto con nombre, descripción, precio actual y stock disponible. Cada Producto pertenece a una Categoría principal y se puede clasificar con varias Etiquetas. Una categoría o una etiqueta puede quedar sin productos.',
    'Cada Cliente registrado tiene nombre, apellidos, teléfono y correo electrónico único. Puede gestionar varias direcciones de envío, facturación o uso mixto. Cuando tiene una dirección apta para envío, puede marcar una como Dirección predeterminada. Solo puede seleccionar una dirección propia.',
    'Cada Cliente tiene un único Carrito activo. En el contenido del carrito se guarda una fila por Producto con cantidad y fecha de adición. Al añadir o modificar una línea se comprueba la existencia física y la disponibilidad para nuevas compras. Los carritos abiertos no reservan existencias.',
    'Al finalizar la compra se crea un Pedido y se vacía el Carrito en la misma operación. El Pedido registra fecha de creación, Dirección de envío elegida, domicilio de envío copiado, gastos de envío, descuento aplicado, total exigible y estado actual. La línea de pedido conserva cantidad y precio unitario de venta. Una edición posterior del perfil o del catálogo no altera el historial.',
    'Un Pedido pendiente admite varios Intentos de pago. Cada intento registra referencia de transacción única, método de pago, importe, fecha y resultado. Cuando se confirma un pago aprobado se descuenta el stock de las líneas y cambia el estado a pagado. Los estados del Pedido son pendiente de pago, pagado, enviado, entregado y cancelado.',
    'Un Pedido puede emplear un solo Cupón. El Cupón tiene código único, tipo de descuento porcentual o fijo, valor del descuento, caducidad y límite de usos totales. Antes de aplicarlo se comprueba su vigencia, que queden usos disponibles y que el Cliente no haya usado ese mismo Cupón en otro Pedido.',
  ],
  tables: [
    record('Categoría', text('nombre')),
    record('Etiqueta', { ...text('nombre'), isUnique: true }),
    record('Producto', text('nombre'), text('descripción'), decimal('precio actual'), integer('stock disponible')),
    record('Cliente', text('nombre'), text('apellidos'), text('teléfono'), { ...text('correo electrónico'), isUnique: true }),
    record('Dirección', text('destinatario'), text('calle y número'), text('código postal'), text('localidad'), text('país'), text('tipo de dirección')),
    record('Dirección predeterminada'),
    record('Carrito'),
    record('Pedido', stamp('fecha de creación'), text('domicilio de envío'), decimal('gastos de envío'),
      decimal('descuento aplicado'), decimal('total exigible'), text('estado actual')),
    record('Intento de pago', { ...text('referencia de transacción'), isUnique: true }, text('método de pago'),
      decimal('importe'), stamp('fecha de intento'), text('resultado')),
    record('Confirmación de pago', stamp('fecha de confirmación')),
    record('Cupón', { ...text('código'), isUnique: true }, text('tipo de descuento'), decimal('valor del descuento'),
      date('caducidad'), integer('límite de usos')),
    record('Aplicación de cupón'),
  ],
  links: [
    many('clasifica en categoría', 'Categoría', 'Producto'),
    junction('etiquetado', 'Producto', 'Etiqueta'),
    many('posee dirección', 'Cliente', 'Dirección'),
    link('elige predeterminada', 'Cliente', 'Dirección predeterminada', 1, 1),
    link('apunta a dirección', 'Dirección', 'Dirección predeterminada', 1, 1),
    link('dispone de carrito', 'Cliente', 'Carrito', 1, 1, { aMin: 1 }),
    junction('contenido del carrito', 'Carrito', 'Producto', integer('cantidad'), stamp('fecha de adición')),
    many('realiza pedido', 'Cliente', 'Pedido'),
    many('dirección de envío', 'Dirección', 'Pedido'),
    link('línea de pedido', 'Pedido', 'Producto', 'N', 'N', { aMin: 1, bMin: 0,
      attributes: [integer('cantidad'), decimal('precio unitario de venta')] }),
    many('recibe intento', 'Pedido', 'Intento de pago'),
    link('confirma pedido', 'Pedido', 'Confirmación de pago', 1, 1),
    link('confirma intento', 'Intento de pago', 'Confirmación de pago', 1, 1),
    many('aplica cliente', 'Cliente', 'Aplicación de cupón'),
    many('aplica cupón', 'Cupón', 'Aplicación de cupón'),
    link('descuenta pedido', 'Pedido', 'Aplicación de cupón', 1, 1),
  ],
})

function columnIds(table: Table, names: string[]) {
  return names.map((name) => {
    const column = table.columns.find((item) => item.name === name)
    if (!column) throw new Error(`Falta la columna ${table.name}.${name} en el ejemplo de ventas online.`)
    return column.id
  })
}

function unique(table: Table, ...names: string[]) {
  table.uniques.push({ columns: columnIds(table, names) })
}

function scopeReference(source: Table, target: Table, context: string) {
  const key = source.foreignKeys.find(({ refTable }) => refTable === target.id)
  if (!key) throw new Error(`Falta la FK de ${source.name} a ${target.name} en el ejemplo de ventas online.`)
  // La segunda columna comprueba que la fila elegida pertenece al mismo cliente o pedido.
  key.columns = [...key.columns, ...columnIds(source, [context])]
  key.refColumns = [...key.refColumns, ...columnIds(target, [context])]
}

function check(table: Table, suffix: string, expression: string) {
  table.checks.push({ name: `ck_${table.name}_${suffix}`, expression })
}

const solution = `
<h2>Solución comentada</h2>
<h3>Claves y cardinalidades</h3>
<p>La relación 1:1 Cliente–Carrito se traduce en una FK obligatoria y única en Carrito. Se crea el carrito al registrar al cliente y se reutiliza después de cada compra. Las tablas de contenido y líneas usan claves compuestas por carrito o pedido y producto. Así, volver a añadir el mismo producto modifica la cantidad de su fila.</p>
<p>Dirección predeterminada permite una sola elección por cliente. Las claves foráneas compuestas exigen que la dirección predeterminada y la de envío del pedido pertenezcan al cliente correspondiente. Al seleccionar una dirección también se verifica que sea apta para envío. Se conserva la FK para identificar la dirección elegida y el domicilio copiado para preservar el historial.</p>
<p>La confirmación de pago es única por pedido y por intento. Una FK compuesta obliga a que el intento pertenezca al pedido que se confirma. La aplicación de cupón es única por pedido y por la pareja cliente–cupón. Una FK compuesta obliga a que el pedido y la aplicación pertenezcan al mismo cliente.</p>
<h3>Transacciones de compra y pago</h3>
<ol>
  <li><p><strong>Añadir al carrito.</strong> Comprueba que la cantidad final de la línea sea positiva y no supere las unidades físicas libres. Las unidades libres son el stock disponible menos las unidades de pedidos pendientes de pago. La comprobación se repite al editar el carrito, al consultarlo y antes de cerrar la compra.</p></li>
  <li><p><strong>Cerrar la compra.</strong> Dentro de una transacción, bloquea el carrito y los productos en orden de identificador. Verifica existencias, dirección propia y cupón si lo hay. Crea un pedido pendiente con al menos una línea, copia precios y domicilio y vacía el carrito. El pedido pendiente reserva sus unidades sin descontarlas todavía del stock físico.</p></li>
  <li><p><strong>Confirmar el pago.</strong> Registra cada intento y conserva los rechazados. Al recibir una aprobación, bloquea los productos y el pedido, comprueba que siga pendiente y que el importe aprobado iguale el total exigible. Inserta una confirmación, resta las cantidades de stock y marca el pedido como pagado en una transacción. Si llega de nuevo la misma notificación, la referencia única y la confirmación existente permiten reconocerla sin repetir el descuento de stock. Si se autoriza otro cobro para un pedido ya confirmado o cancelado, se concilia con el proveedor de pago.</p></li>
  <li><p><strong>Enviar, entregar o cancelar.</strong> El flujo ordinario continúa de pagado a enviado y de enviado a entregado. Una cancelación antes del pago libera la reserva de stock y el uso de cupón pendiente. Los reembolsos, devoluciones y reposiciones posteriores al pago quedan fuera del alcance del ejercicio.</p></li>
</ol>
<h3>Cálculo y vigencia del cupón</h3>
<p>Bloquea la fila del cupón al confirmar el pedido y comprueba la fecha de caducidad, que es inclusiva. Cuenta sus aplicaciones para verificar el cupo. La aplicación reserva un uso al cerrar el pedido y se conserva tras el pago. Si se cancela antes de pagar, se retira la aplicación. Mantén en el pedido el descuento monetario calculado para poder consultar el importe original.</p>
<p>El subtotal suma cantidad × precio histórico de cada línea. Aplica el porcentaje o el importe fijo sobre ese subtotal, con redondeo a céntimos y un máximo igual al subtotal. El total exigible es el subtotal menos el descuento más los gastos de envío. El DDL generado declara claves, referencias y comprobaciones de fila. La aplicación ejecuta las reglas que requieren transacciones o consultar varias filas.</p>
<h3>Comprobación guiada</h3>
<p>Con 5 unidades en stock y un producto a 20 €, compra 2 unidades con un cupón del 10 % y un envío de 5 €. El pedido queda en 41 €. Antes del pago hay 5 unidades físicas y 3 libres. Un intento rechazado no cambia las existencias. Tras confirmar el pago quedan 3 unidades físicas y 3 libres. Un reenvío de la confirmación no vuelve a descontar stock. Si el catálogo pasa a 25 €, la línea sigue conservando los 20 € originales. Comprueba también que el mismo cliente no puede volver a usar ese cupón.</p>`

export const ecommerceExample: GalleryExample = {
  ...example,
  create() {
    const project = example.create()
    const tables = new Map(project.models.relational!.tables.map((table) => [table.name, table]))
    const table = (name: string) => {
      const item = tables.get(name)
      if (!item) throw new Error(`Falta la tabla ${name} en el ejemplo de ventas online.`)
      return item
    }
    const address = table('direccion')
    const order = table('pedido')
    const attempt = table('intento_de_pago')
    const redemption = table('aplicacion_de_cupon')
    unique(address, 'id', 'cliente_id')
    unique(order, 'id', 'cliente_id')
    unique(attempt, 'id', 'pedido_id')
    unique(redemption, 'cliente_id', 'cupon_id')
    scopeReference(table('direccion_predeterminada'), address, 'cliente_id')
    scopeReference(order, address, 'cliente_id')
    scopeReference(table('confirmacion_de_pago'), attempt, 'pedido_id')
    scopeReference(redemption, order, 'cliente_id')
    check(table('producto'), 'importe_stock', 'precio_actual >= 0 AND stock_disponible >= 0')
    check(address, 'tipo', "tipo_de_direccion IN ('envio', 'facturacion', 'mixta')")
    check(table('contenido_del_carrito'), 'cantidad', 'cantidad > 0')
    check(table('linea_de_pedido'), 'cantidad_precio', 'cantidad > 0 AND precio_unitario_de_venta >= 0')
    check(order, 'importes', 'gastos_de_envio >= 0 AND descuento_aplicado >= 0 AND total_exigible >= gastos_de_envio')
    check(order, 'estado', "estado_actual IN ('pendiente_de_pago', 'pagado', 'enviado', 'entregado', 'cancelado')")
    check(attempt, 'importe', 'importe >= 0')
    check(attempt, 'metodo', "metodo_de_pago IN ('tarjeta', 'transferencia', 'monedero_digital')")
    check(attempt, 'resultado', "resultado IN ('pendiente', 'aprobado', 'rechazado')")
    check(table('cupon'), 'descuento', "(tipo_de_descuento = 'porcentaje' AND valor_del_descuento > 0 AND valor_del_descuento <= 100) OR (tipo_de_descuento = 'fijo' AND valor_del_descuento > 0)")
    check(table('cupon'), 'cupo', 'limite_de_usos > 0')
    project.project.descriptionHtml = '<h2>Enunciado</h2>' + project.project.descriptionHtml + solution
    return project
  },
}
