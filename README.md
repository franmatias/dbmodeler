
# DBModeler

Editor web didáctico para modelar bases de datos. Incluye gestión local de proyectos, un editor ER en Chen clásico, un editor relacional manual y ejemplos editables.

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
4. Ajusta los roles y las cardinalidades de cada extremo. Usa **Restricciones exactas** para mostrar el par numérico. Con la opción desactivada, usa las cardinalidades de patas de gallo, que admiten dejar el mínimo o el máximo sin especificar.
5. Usa **Guardar** para crear un punto de restauración en este navegador. **Restaurar** recupera ese punto aunque el autoguardado haya registrado cambios posteriores. **Exportar JSON** descarga una copia portátil y **Descargar imagen** guarda el diagrama completo en PNG o SVG.

La mano de la barra de zoom permite desplazar el lienzo ER arrastrando. También se activa con **H**. Ambos diagramas tienen un minimapa interactivo para recentrar la vista. **Organizar** ofrece cuatro distribuciones: Izquierda-derecha, Pipeline, Snowflake y Compacto. El resultado se puede deshacer. En **Ajustes** puedes elegir entre atributos en óvalos o en círculos con nombre, además de personalizar el fondo, el trazo, la cuadrícula, los bordes y las conexiones.

En **Mis proyectos**, la galería abre como copia **Biblioteca**, **Tienda**, **Hospital**, **Universidad** y **Ventas en estrella**. El ejemplo de ventas se abre en el editor relacional, con la tabla de hechos y sus cuatro dimensiones. **Campus de formación** muestra jerarquías de dos niveles, una entidad débil, una relación identificadora, una reflexiva, atributos compuestos y cardinalidades exactas.

## Alcance actual

El editor emplea un lienzo SVG y persistencia IndexedDB con `idb`. El formato 1.0.0 admite relaciones binarias y reflexivas, especializaciones, etiquetas, posiciones de atributos y ajustes visuales en Chen.

- **Enunciado** admite títulos, listas, citas, resaltados de fondo por categoría e imágenes PNG o SVG. Puedes copiar los resaltados a las notas, revisar sus asignaciones antes de añadirlos al modelo ER e insertar como imagen un diagrama Mermaid validado. El enunciado y las notas se incluyen en el JSON del proyecto y se pueden exportar a Markdown o imprimir como PDF.
- **Normalización** permite introducir hasta 14 atributos y declarar dependencias funcionales, por ejemplo `alumno, asignatura → nota`. Calcula claves candidatas, cobertura mínima, cierres, 2FN, 3FN y BCNF, y propone una descomposición a 3FN. La atomicidad de 1FN se declara de forma manual. El ejercicio se guarda con el proyecto.
- **Ingeniería inversa** analiza localmente DDL pegado o un archivo de hasta 1 MiB. Previsualiza el esquema relacional y genera también el diagrama Entidad–relación editable. Las claves y la nulabilidad sirven para inferir relaciones y cardinalidades, incluidas las N:M con una tabla intermedia identificable. En **Relacional** puedes recuperar los modelos previos a la importación.

En la pestaña **Relacional** puedes añadir tablas y columnas, establecer nulabilidad y valores por defecto, y configurar claves primarias y foráneas simples o compuestas. Para una clave compuesta, marca las columnas de la primaria en el orden deseado. Las claves foráneas permiten elegir las acciones de borrado y actualización y se comprueba la compatibilidad de tipos.

Si el proyecto contiene entidades, **Convertir modelo ER** muestra qué tablas se crearán, modificarán o eliminarán y qué reglas se aplican. Al reemplazar un esquema previo se conserva una copia local que se puede recuperar desde la pestaña **Relacional**. La estrategia de jerarquías emplea una tabla por supertipo y una por subtipo, vinculadas por su clave.

El **Diagrama relacional** muestra tablas, tipos y claves, con conexiones desde cada columna foránea hasta su referencia. Arrastra las tablas para ajustar la disposición o selecciónalas para editarlas. **Resaltar referencias** muestra el sentido de las líneas de la tabla seleccionada, o de todas si no hay selección. El diagrama se puede ver a pantalla completa y exportar como PNG o SVG. El menú **Vista** permite ocultar tipos o claves y reducir el tamaño de las tarjetas. **Ayuda** explica entidades fuertes y débiles, relaciones, cardinalidades y claves con ejemplos.

En **SQL** puedes generar DDL para MySQL/MariaDB, PostgreSQL, SQLite, Oracle y Microsoft SQL Server, copiarlo y descargarlo. La última salida de cada dialecto se guarda en el navegador. Si cambia el esquema relacional, la salida queda marcada hasta que la regeneres.

Quedan pendientes las estrategias alternativas de jerarquías y las opciones de formato avanzadas del generador.

## Licencia

MIT.

El cálculo del trazado utiliza [elkjs 0.12.2](https://www.npmjs.com/package/elkjs/v/0.12.2), distribuido conforme a la [Eclipse Public License 2.0](public/third-party/elkjs-LICENSE.md).
