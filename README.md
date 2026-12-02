
# DBModeler

Editor web didáctico para modelar bases de datos. Esta primera entrega incluye gestión local de proyectos, un editor ER en Chen clásico, importación y exportación de proyectos ER y una plantilla de clientes y pedidos.

## Desarrollo

Con Node.js 24.14.0 y pnpm 10.30.0:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Abre la dirección que muestra Vite. El sitio usa la base `/dbmodeler/` y rutas con hash para GitHub Pages.

La rama `main` se publica automáticamente en [GitHub Pages](https://franmatias.github.io/dbmodeler/) mediante GitHub Actions.

```sh
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

## Primer diagrama

1. Crea un proyecto o abre el ejemplo de clientes y pedidos.
2. Añade entidades, selecciona una y define sus atributos en **Propiedades**.
3. Activa **Conectar** y selecciona las dos entidades. Para una relación reflexiva, usa **Añadir relación reflexiva** en las propiedades de una entidad.
4. Ajusta los roles y las cardinalidades de cada extremo. Puedes arrastrar entidades, atributos y etiquetas. Usa la rueda para acercar y mantén Espacio con el foco en el lienzo para desplazarlo.
5. Usa **Guardar** para crear un punto de restauración en este navegador. **Restaurar** recupera ese punto aunque el autoguardado haya registrado cambios posteriores. **Exportar JSON** descarga una copia portátil y **Descargar imagen** guarda el diagrama completo en PNG.

La mano de la barra de zoom permite desplazar el lienzo arrastrando. También se activa con **H**. **Ajustar a pantalla** encuadra el contenido y **Organizar** recoloca las entidades y relaciones sin perder las posiciones relativas de los atributos. El botón **Ajustes**, junto al tema, permite personalizar el fondo, el trazo, la cuadrícula, los bordes y las conexiones.

En **Mis proyectos**, abre **Campus de formación** para ver jerarquías de dos niveles, una entidad débil, una relación identificadora, una reflexiva, atributos compuestos y cardinalidades exactas.

## Alcance actual

El editor emplea un lienzo SVG y persistencia IndexedDB con `idb`. El formato 1.0.0 admite relaciones binarias y reflexivas, especializaciones, etiquetas, posiciones de atributos y ajustes visuales en Chen. Las siguientes etapas de la especificación incluyen el esquema relacional, la conversión explicada y SQL.

## Licencia

MIT.
