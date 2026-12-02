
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
3. Activa **Relación** y selecciona sus dos extremos. Para una relación reflexiva, selecciona dos veces la misma entidad.
4. Ajusta las cardinalidades y los roles. Puedes mover los nodos, usar la rueda para acercar, y mantener Espacio con el foco en el lienzo para desplazarlo.
5. Exporta una copia `.dbm.json`. El navegador también guarda el proyecto automáticamente en IndexedDB.

## Alcance actual

El editor emplea un lienzo SVG y persistencia IndexedDB con `idb`. El formato 1.0.0 admite modelos ER binarios en Chen clásico en esta entrega. Las siguientes etapas de la especificación incluyen el esquema relacional, la conversión explicada, SQL y exportación gráfica. El formato actual valida los documentos compatibles de esta entrega.

## Licencia

MIT.
