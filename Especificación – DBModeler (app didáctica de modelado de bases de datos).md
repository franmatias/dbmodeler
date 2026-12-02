# DBModeler — Especificación funcional y técnica v0.2

*Aplicación web didáctica para diseñar diagramas ER, esquemas relacionales y esquemas en estrella, y generar SQL DDL. Estado: borrador ampliado sobre el análisis inicial. Fecha: 2 de diciembre de 2026.*

## 1. Resumen y observaciones sobre el borrador inicial

El borrador describe bien el flujo ER → relacional → SQL, pero conviene corregir varios puntos antes de implementar:

- **Lenguaje de producto, no de investigación.** Frases como «las fuentes indican…» o «no parece ofrecer…» deben sustituirse por decisiones firmes (qué entra y qué no entra en cada versión).
- **Faltan funciones críticas de un editor:** deshacer/rehacer, copiar/pegar, zoom/desplazamiento, selección múltiple, alineación y auto-organización.
- **Mezcla de notaciones.** Se citan atributos como nodos (notación Chen) y *crow's foot* (atributos dentro de la entidad). Se propone un **único modelo de datos** con dos modos de visualización (sección 4.1).
- **Cardinalidad ambigua.** «Mandatory-many/optional-one…» son en realidad pares (mínimo, máximo) por extremo de la relación. Se modelan como tales (sección 4.3).
- **Falta una capa de validación** (reglas de diseño) y de **trazabilidad** de la conversión (qué tabla/columna procede de qué elemento ER).
- **Al ser «didáctica»,** faltan funciones pedagógicas: explicación de la conversión paso a paso, ejemplos, ejercicios, avisos de buenas prácticas.
- **Persistencia y compartición** exigen un formato de archivo versionado y validado (sección 8).

### 1.1 Objetivos

1. Cubrir el flujo completo: modelo conceptual → lógico → físico (SQL).
2. Funcionar 100 % en el navegador, sin servidor ni cuenta, con datos privados por defecto.
3. Enseñar: cada transformación debe ser explicable y trazable.
4. Producir SQL correcto y legible para varios SGBD.

### 1.2 No objetivos (v1)

- Conexión en vivo con un SGBD, ejecución de consultas del usuario o ingeniería inversa desde una base desplegada.
- Colaboración en tiempo real (el diseño del formato lo hará posible más adelante).
- Generación de DML, procedimientos almacenados, triggers o vistas.

### 1.3 Perfiles de usuario

| Perfil | Necesidad principal |
| --- | --- |
| Estudiante | Aprender el paso ER→relacional, recibir avisos y explicaciones |
| Docente | Preparar ejercicios y soluciones, compartir archivos de proyecto, exportar PNG/PDF |
| Analista de datos | Esquemas en estrella y DDL para almacenes de datos |
| Desarrollador | DDL por dialecto, importación/exportación de DBML y SQL |

## 2. Alcance por versiones

| Versión | Contenido |
| --- | --- |
| **MVP (v0.1)** | Editor ER en Chen extendido, esquema relacional manual, conversión ER→relacional, SQL (MySQL/MariaDB, PostgreSQL, SQLite), PNG, guardado en IndexedDB, import/export JSON, modo claro/oscuro/sistema |
| **v1.0** | Esquema en estrella, alternancia Chen/crow's foot, validaciones con panel de problemas, deshacer/rehacer persistente, SQL Oracle, perfiles de notación moderna, especialización/generalización (ISA), exportación SVG/PDF, vista de árbol accesible, plantillas, i18n es/en, PWA offline, ejemplos y modo guiado |
| **v1.1** | Importar DBML y pegar un script DDL (sin conexión a BD), exportar DBML, especialización/generalización, versiones (snapshots) de proyecto, importar/exportar UML de clases, datos de ejemplo, diccionario de datos y CLI |
| **v2.0** | Analizador de normalización (dependencias funcionales), validación del DDL con analizadores sintácticos de cada dialecto, otros dialectos (SQL Server) |

## 3. Requisitos funcionales

Nomenclatura: **RF-\<módulo>-\<n>**. Prioridad: **M** (MVP), **V** (v1.0), **P** (posterior).

### 3.1 Gestión de proyectos (PRJ)

| ID | Requisito | Prio |
| --- | --- | --- |
| RF-PRJ-01 | Crear, abrir, renombrar, duplicar y eliminar proyectos desde una pantalla «Mis proyectos» con miniatura y fecha de modificación | M |
| RF-PRJ-02 | Un proyecto contiene un modelo ER, un modelo relacional y/o un esquema en estrella, cada uno con uno o varios diagramas (lienzos) | M |
| RF-PRJ-03 | Autoguardado con *debounce* (≈1 s) e indicador de estado («Guardado», «Guardando…», «Error») | M |
| RF-PRJ-04 | Importar/exportar proyecto como archivo `.dbm.json` (sección 8) | M |
| RF-PRJ-05 | Compartir por enlace con el proyecto comprimido en el fragmento de URL (limitado a tamaño razonable; si excede, ofrecer archivo) | V |
| RF-PRJ-06 | Galería de ejemplos (Biblioteca, Tienda, Hospital, Universidad, Ventas en estrella) que se abren como copia | V |
| RF-PRJ-07 | Instantáneas (versiones) con nombre y restauración | P |

### 3.2 Editor de lienzo (CAN)

| ID | Requisito | Prio |
| --- | --- | --- |
| RF-CAN-01 | Zoom (rueda, pellizco, atajos `+`/`-`/`0`), desplazamiento (arrastre con espacio o botón central), «ajustar a pantalla» | M |
| RF-CAN-02 | Selección simple y múltiple (Shift/Ctrl+clic, rectángulo de selección, Ctrl+A) | M |
| RF-CAN-03 | Mover con ratón y con flechas (1 px; **Shift** = 10 px; respetar cuadrícula si está activa) | M |
| RF-CAN-04 | `Supr`/`Delete` elimina selección; `Esc` cancela la acción en curso (conexión, arrastre, edición de texto) o limpia selección | M |
| RF-CAN-05 | **Deshacer/rehacer** ilimitado en sesión (`Ctrl+Z`, `Ctrl+Shift+Z`/`Ctrl+Y`) basado en comandos | M |
| RF-CAN-06 | Copiar, cortar, pegar y duplicar (`Ctrl+C/X/V/D`), regenerando identificadores y evitando nombres duplicados | V |
| RF-CAN-07 | Cuadrícula con *snap*, guías de alineación, alinear/distribuir selección | V |
| RF-CAN-08 | Minimapa, controles de zoom, panel de propiedades lateral y menú contextual | M |
| RF-CAN-09 | Auto-organización (layout) jerárquico con opción de aplicar solo a la selección | V |
| RF-CAN-10 | Edición en línea: doble clic o `F2` para renombrar; `Tab` pasa al siguiente campo; `Enter` confirma | M |
| RF-CAN-11 | Operación por teclado completa: `Tab` recorre nodos, `Enter`/`Espacio` selecciona, flechas mueven, `Esc` cancela. Los cambios se anuncian con regiones `aria-live` | M |
| RF-CAN-12 | Gestos táctiles (arrastrar, pellizcar, pulsación larga = menú contextual) | V |

### 3.3 Modelado entidad-relación (ER)

| ID | Requisito | Prio |
| --- | --- | --- |
| RF-ER-01 | Entidades regulares y débiles (borde doble en Chen; indicación visual equivalente en *crow's foot*) | M |
| RF-ER-02 | Atributos: simple, **clave** (identificador, simple o compuesto), **único**, **multivaluado**, **derivado**, **compuesto** (con subatributos), **opcional**; combinables (p. ej. único + opcional) | M |
| RF-ER-03 | Relaciones binarias con nombre, roles por extremo y atributos propios | M |
| RF-ER-04 | Participación y cardinalidad por extremo como par (mín,máx) (sección 4.3) | M |
| RF-ER-05 | Relaciones reflexivas (recursivas) y múltiples relaciones entre las mismas entidades | M |
| RF-ER-06 | Relación de identificación para entidades débiles | M |
| RF-ER-07 | Relaciones ternarias y n-arias | V |
| RF-ER-08 | Especialización/generalización (ISA) con restricciones disjunta/solapada y total/parcial | V |
| RF-ER-09 | Notación configurable sobre el modelo de **Chen clásico extendido** (con jerarquías), que es el modelo conceptual por motivos didácticos y no se sustituye. Los símbolos se pueden incluir o convertir a una notación más moderna mediante perfiles de notación, sin alterar el modelo (14.11) | V |
| RF-ER-10 | Tipo de dato lógico opcional por atributo (texto, entero, decimal, fecha, booleano…) para mejorar el SQL | M |
| RF-ER-11 | Notas/comentarios en el lienzo y descripción por elemento (se exportan como `COMMENT`/comentarios SQL) | V |

### 3.4 Esquema relacional (REL)

| ID | Requisito | Prio |
| --- | --- | --- |
| RF-REL-01 | Tablas con columnas: nombre, tipo de dato (con longitud/precisión), nulabilidad, valor por defecto, autoincremental | M |
| RF-REL-02 | Clave primaria simple o compuesta | M |
| RF-REL-03 | Claves foráneas (simples y compuestas) con `ON DELETE` / `ON UPDATE` (`NO ACTION`, `RESTRICT`, `CASCADE`, `SET NULL`, `SET DEFAULT`) | M |
| RF-REL-04 | Restricciones `UNIQUE` y `CHECK` (expresión libre, validada de forma básica) | V |
| RF-REL-05 | Líneas de integridad referencial dibujadas conectando *handle* de columna FK con columna PK; el sistema comprueba compatibilidad de tipos | M |
| RF-REL-06 | Reordenar columnas por arrastre; eliminar con aviso de dependencias (FK que apuntan a la columna) | M |
| RF-REL-07 | Índices (simples, compuestos, únicos) | V |
| RF-REL-08 | Mostrar/ocultar tipos y claves; vista compacta | V |

### 3.5 Esquema en estrella (STAR)

| ID | Requisito | Prio |
| --- | --- | --- |
| RF-STAR-01 | Tablas de hechos (con **medidas** y **granularidad** declarada) y tablas de dimensión (con atributos y jerarquías) | V |
| RF-STAR-02 | Clave sustituta (*surrogate key*) por dimensión y claves foráneas en el hecho; la PK del hecho puede ser compuesta | V |
| RF-STAR-03 | Dimensión de tiempo generable con plantilla (día, mes, trimestre, año) | V |
| RF-STAR-04 | Marcar dimensiones degeneradas y dimensiones conformadas | P |
| RF-STAR-05 | Tipo de SCD (0, 1, 2) por dimensión: añade columnas `fecha_inicio`, `fecha_fin`, `es_actual` en el tipo 2 | P |
| RF-STAR-06 | Variante copo de nieve (dimensiones normalizadas) | P |
| RF-STAR-07 | Validaciones: hecho sin dimensiones, dimensión sin clave, medida sin tipo numérico | V |

### 3.6 Conversión ER → relacional (CONV)

La conversión es una acción de un clic, **determinista, idempotente y trazable**.

| Elemento ER | Resultado relacional |
| --- | --- |
| Entidad regular | Una tabla |
| Atributo simple / opcional | Columna (`NOT NULL` si no es opcional) |
| Atributo clave | Columna(s) de la PK |
| Atributo único | Columna con `UNIQUE` |
| Atributo compuesto | Se aplana: una columna por subatributo con prefijo (`direccion_calle`) |
| Atributo multivaluado | Tabla propia con FK a la entidad; PK = (FK + valor) |
| Atributo derivado | No se almacena; opción para columna generada o comentario |
| Relación 1:N | FK en el lado «N» hacia el lado «1»; `NOT NULL` si el lado «N» tiene participación mínima 1 |
| Relación 1:1 | FK con `UNIQUE` en el lado de participación total (o el que se elija); si ambas son totales, opción de fusionar tablas |
| Relación N:M | Tabla intermedia con FK a ambas entidades; PK compuesta; atributos de la relación como columnas |
| Relación reflexiva | FK a la misma tabla (1:N) o tabla intermedia (N:M) |
| Relación ternaria | Tabla intermedia con FK a las tres entidades |
| Entidad débil | Tabla con PK compuesta (PK del propietario + discriminante) y FK con `ON DELETE CASCADE` |
| ISA (posterior) | Estrategia elegible: tabla única, tabla por tipo o tabla por subclase |

Requisitos adicionales:

- **RF-CONV-01** Cada tabla, columna y restricción generada guarda un campo `origin` con el id del elemento ER que la originó (trazabilidad y explicación).
- **RF-CONV-02** Antes de aplicar, mostrar una **vista previa de cambios** (diff). Si ya existe un esquema relacional vinculado, ofrecer *fusionar* (preserva ediciones manuales y posiciones) o *regenerar*.
- **RF-CONV-03** **Modo explicado:** panel que narra la regla aplicada a cada elemento («La relación N:M *Inscribe* se convierte en la tabla intermedia *Inscripcion*…»).
- **RF-CONV-04** Opciones: convención de nombres (snake\_case, camelCase, PascalCase), plural/singular, sufijo de FK (`_id`), tipo de clave sustituta.
- **RF-CONV-05** Bloquear la conversión si hay errores de validación críticos y enlazar a cada problema.

### 3.7 Validación y asistencia didáctica (VAL)

- **RF-VAL-01** Panel de problemas con severidad (error/aviso/sugerencia), navegación al elemento y *quick fixes*.
- **RF-VAL-02** Reglas mínimas: entidad sin identificador; nombres duplicados (entidad, atributo dentro de entidad, tabla, columna); palabras reservadas del dialecto elegido; entidad débil sin relación de identificación; relación con menos de dos participantes; relación sin cardinalidad; FK a columna no PK/única; tipos incompatibles en FK; ciclos de FK obligatorios (imposibles de insertar); entidades aisladas.
- **RF-VAL-03** Cada regla tiene un identificador estable (`ER001`…), un texto didáctico y enlace a una explicación breve en la sección «Aprender».
- **RF-VAL-04** Eliminado: no hay modo docente; todas las personas usan las mismas funciones (sección 14).

### 3.8 Generación de SQL (SQL)

| ID | Requisito | Prio |
| --- | --- | --- |
| RF-SQL-01 | `CREATE TABLE` con columnas, tipos, `NOT NULL`, `DEFAULT`, `PRIMARY KEY`, `UNIQUE`, `CHECK` | M |
| RF-SQL-02 | `FOREIGN KEY ... REFERENCES ... ON DELETE/UPDATE` | M |
| RF-SQL-03 | **Orden topológico** de creación de tablas; si hay ciclos, crear las FK con `ALTER TABLE` al final | M |
| RF-SQL-04 | Dialecto elegible: MySQL/MariaDB, PostgreSQL, SQLite y Oracle mediante adaptadores (14.9) | M/V |
| RF-SQL-05 | Mapeo de tipos lógicos → físicos por dialecto (p. ej. autoincremental: `GENERATED ... AS IDENTITY`, `AUTO_INCREMENT`, `IDENTITY(1,1)`) | M |
| RF-SQL-06 | `CREATE INDEX`, `COMMENT ON` / comentarios, `DROP TABLE IF EXISTS` opcional | V |
| RF-SQL-07 | Opciones: nombres entrecomillados, esquema por defecto, mayúsculas de palabras clave, comentarios didácticos (origen de cada tabla) | V |
| RF-SQL-08 | Visor con resaltado, copiar, descargar `.sql`/`.txt`, formato consistente | M |
| RF-SQL-09 | Aviso cuando una característica del modelo no existe en el dialecto (p. ej. `CHECK` en MySQL antiguo) | V |

### 3.9 Exportación (EXP)

| ID | Requisito | Prio |
| --- | --- | --- |
| RF-EXP-01 | PNG con resolución elegible (1×, 2×, 3×), fondo transparente u opaco, solo selección o diagrama completo ajustado a su contenido | M |
| RF-EXP-02 | SVG (vectorial) y PDF para documentación | V |
| RF-EXP-03 | SQL (copiar/descargar), JSON de proyecto, DBML | M/V |
| RF-EXP-04 | La exportación no debe incluir elementos de interfaz (minimapa, controles, selección) | M |

## 4. Decisiones de modelado

### 4.1 Un modelo, dos notaciones

En el modelo de datos los atributos pertenecen **siempre a su entidad** (o a una relación). La notación Chen los dibuja como elipses conectadas; *crow's foot* los dibuja como filas dentro del rectángulo. Así se evita duplicar lógica y cambiar de notación es solo cambiar la vista.

**Ampliación (14.11):** el modelo conceptual es siempre Chen clásico extendido (con jerarquías); los perfiles de notación solo cambian los símbolos y la disposición, nunca el modelo.

### 4.2 Separar semántica de presentación

El modelo (`models`) no contiene coordenadas. Las posiciones, tamaños, rutas de aristas y estilos viven en `diagrams`. Esto permite varias vistas del mismo modelo, fusionar proyectos sin conflictos de layout y regenerar el relacional sin perder posiciones.

### 4.3 Cardinalidad como (mín, máx)

Cada extremo de una relación tiene `min ∈ {0,1}` y `max ∈ {1,N}`:

| Nombre del borrador | Par | Lectura |
| --- | --- | --- |
| Optional-one | (0,1) | como máximo uno |
| Mandatory-one | (1,1) | exactamente uno |
| Optional-many | (0,N) | cero o varios |
| Mandatory-many | (1,N) | uno o varios |

El esquema JSON admite máximos numéricos (p. ej. (2,5)) para futura notación mín-máx.

## 5. Interfaz y experiencia de usuario

- **Layout:** barra superior (proyecto, deshacer/rehacer, exportar, tema), paleta de herramientas a la izquierda, lienzo central, panel de propiedades a la derecha, panel inferior con pestañas *Problemas* / *SQL* / *Explicación*.
- **Pestañas de modelo:** ER · Relacional · Estrella · SQL.
- **Responsive:** escritorio (completo), tablet (paneles colapsables), móvil (lectura, navegación y edición básica; los paneles pasan a *drawer* inferior).
- **Tema:** claro / oscuro / sistema. Se implementa con variables CSS y la clase `dark` en `<html>`; el lienzo, los nodos, las aristas y el visor SQL usan los mismos *tokens*. La preferencia «sistema» escucha `prefers-color-scheme`. Evitar parpadeo inicial aplicando el tema en un *script* previo a montar Vue.
- **Paleta de comandos** (`Ctrl+K`) con todas las acciones y atajos.
- **Estados vacíos** con guía de primeros pasos, y *tour* inicial opcional.

### 5.1 Atajos de teclado

| Atajo | Acción |
| --- | --- |
| `Tab` / `Shift+Tab` | Recorrer elementos |
| `Enter` / `Espacio` | Seleccionar / activar el elemento enfocado |
| Flechas (+`Shift`) | Mover seleccionado (1 / 10 px) |
| `Supr` / `Retroceso` | Eliminar selección |
| `Esc` | Cancelar acción o deseleccionar |
| `F2` | Renombrar |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Deshacer / rehacer |
| `Ctrl+C/X/V/D` | Copiar / cortar / pegar / duplicar |
| `Ctrl+A` | Seleccionar todo |
| `Ctrl+S` | Forzar guardado y exportar archivo |
| `Ctrl+K` | Paleta de comandos |
| `+` / `-` / `0` | Zoom / restablecer |

### 5.2 Accesibilidad e internacionalización

Buenas prácticas de accesibilidad, sin requisito normativo ni certificación (referencia WCAG 2.2 AA): contraste suficiente en ambos temas, foco visible, todo el flujo operable por teclado, nombres accesibles en nodos y aristas, anuncios con `aria-live`, `prefers-reduced-motion`. Interfaz en español e inglés desde v1.0 (catálogo de mensajes externalizado desde el MVP).

## 6. Requisitos no funcionales

| Área | Requisito |
| --- | --- |
| Rendimiento | Interacción fluida (≥ 50 fps al arrastrar) con 100 nodos y 150 aristas; aceptable con 500 nodos; autoguardado sin bloquear la interfaz |
| Tamaño | Presupuesto inicial < 250 KB gzip de JS; carga diferida de exportadores, generadores por dialecto y módulos pesados |
| Privacidad | Sin telemetría ni envío de datos; todo local. Declararlo en la interfaz |
| Offline | PWA con *service worker* tras el MVP |
| Navegadores | Últimas dos versiones de Chrome, Edge, Firefox y Safari (escritorio y móvil) |
| Seguridad | Todo archivo importado se valida y sanea antes de usarse (sección 8.3) |
| Calidad | TypeScript estricto, ESLint, cobertura de dominio ≥ 90 %, CI en cada *push* |
| Fiabilidad | Migraciones de formato probadas; recuperación ante datos corruptos (copia automática antes de migrar) |

## 7. Arquitectura

### 7.1 Capas

1. **Dominio (TypeScript puro, sin Vue):** tipos del modelo, validaciones, conversión ER→relacional, generadores SQL por dialecto, migraciones de formato. Ejecutable en Vitest sin DOM y reutilizable en un *Web Worker*.
2. **Servicios:** persistencia (Dexie), importación/exportación, exportación de imagen, plantillas de ejemplo.
3. **Estado (Pinia, *setup stores*):** `useProjectStore` (proyecto activo y modelos), `useEditorStore` (herramienta, selección, viewport), `useHistoryStore` (comandos deshacer/rehacer), `useSettingsStore` (tema, idioma, dialecto, convenciones), `useProblemsStore`.
4. **UI (Vue 3 + Composition API + `<script setup lang="ts">`):** componentes de lienzo, nodos personalizados, paneles, diálogos.

### 7.2 Estructura de carpetas

```
src/
  domain/            # puro TS
    model/  validation/  convert/  sql/{postgres,mysql,sqlite,mssql,oracle}/  migrations/
  services/          # storage, export, share
  stores/            # Pinia
  features/{er,relational,star,sql,projects,learn}/
  components/        # UI genérica (basada en Reka UI)
  composables/       # useTheme, useShortcuts, useAutosave...
  workers/           # conversión y SQL fuera del hilo principal
  i18n/  router/  assets/
tests/{unit,component,e2e,fixtures}/
```

### 7.3 Rutas (Vue Router)

`/` (inicio) · `/projects` · `/p/:id/er` · `/p/:id/relational` · `/p/:id/star` · `/p/:id/sql` · `/examples` · `/learn/:topic` · `/import` · `/settings`. Se usa *hash history* si el alojamiento no permite reescritura a `index.html`; en caso contrario, *web history*.

### 7.4 Deshacer/rehacer

Patrón **Command** (o parches inversos): cada acción del usuario es un comando atómico con `do()` y `undo()`; las acciones compuestas (conversión, pegar, eliminar con dependencias) se agrupan en una transacción. Las operaciones continuas (arrastrar) generan un único comando al soltar.

### 7.5 Estrategia de generación de SQL

Se define una **interfaz de adaptador por dialecto** (`SqlDialectAdapter`) sobre una representación intermedia (el modelo relacional). MySQL/MariaDB, PostgreSQL y Oracle pueden apoyarse en un motor auxiliar (`@dbml/core`, 14.9); SQLite y todo lo que ese motor no exprese se generan con código propio. La decisión definitiva entre motor auxiliar y generador propio se toma con una prueba de concepto con criterios medibles (14.9).

## 8. Modelo de datos y formato de archivo

### 8.1 Principios

- Identificadores **estables** (UUID v7/ULID como cadena) para todo elemento; los nombres pueden cambiar sin romper referencias.
- Formato **versionado** (`formatVersion` semántica) con migraciones.
- Autocontenido y legible por humanos; sin binarios (las miniaturas no se exportan).
- Extensión `.dbm.json` y tipo MIME `application/vnd.dbmodeler+json`.

### 8.2 Esquema (TypeScript)

```ts
interface ProjectFile {
  format: "dbmodeler-project";
  formatVersion: "1.0.0";
  generator: { name: string; version: string };
  project: {
    id: string; name: string; description?: string;
    createdAt: string; updatedAt: string;          // ISO 8601 UTC
    author?: { name?: string }; locale: "es" | "en";
    tags?: string[]; license?: string;
  };
  settings: {
    sqlDialect: "mysql" | "postgres" | "sqlite" | "oracle"; sql: { quoteIdentifiers: boolean; keywordCase: "upper" | "lower"; comments: boolean; engine: "auto" | "dbml" | "native" };
    naming: "snake_case" | "camelCase" | "PascalCase";
    notation: { preset: "chenClassic" | "chenModern" | "crowsFoot" | "uml"; overrides?: Record<string, string> };
    fkSuffix: string; pluralTables: boolean; keyStrategy: "natural" | "surrogate"; isaStrategy: "superAndSubTables" | "singleTable" | "concreteTables";
  };
  models: { er?: ErModel; relational?: RelationalModel; star?: StarModel };
  diagrams: Diagram[];            // presentación, separada del modelo
  links?: { erToRelational?: Trace[] }; // trazabilidad de conversión
  outputs?: SqlOutput[]; /* opcional, desactivado por defecto (14.10) */ integrity?: { algorithm: "sha-256"; hash: string };
}

interface ErModel {
  entities: { id: string; name: string; weak: boolean;
              identifyingRelationshipId?: string; description?: string;
              attributes: ErAttribute[] }[];
  relationships: { id: string; name: string; identifying?: boolean;
                   ends: { entityId: string; role?: string;
                           min: 0 | 1; max: 1 | "N" | number }[];   // ≥ 2 extremos
                   attributes: ErAttribute[] }[];
}

interface ErAttribute {
  id: string; name: string;
  kind: "simple" | "composite" | "derived";
  isKey: boolean; isUnique: boolean; isMultivalued: boolean; isOptional: boolean;
  dataType?: LogicalType; children?: ErAttribute[]; derivation?: string;
}

interface RelationalModel {
  tables: { id: string; name: string; origin?: string;
            columns: { id: string; name: string; type: PhysicalType; nullable: boolean;
                       default?: string; autoIncrement?: boolean; origin?: string }[];
            primaryKey: string[];                        // ids de columnas
            uniques: { name?: string; columns: string[] }[];
            checks: { name?: string; expression: string }[];
            indexes: { name?: string; columns: string[]; unique?: boolean }[];
            foreignKeys: { id: string; name?: string; columns: string[];
                           refTable: string; refColumns: string[];
                           onDelete: RefAction; onUpdate: RefAction }[] }[];
}

interface StarModel {
  facts: { id: string; name: string; grain: string;
           measures: { id: string; name: string; type: PhysicalType; aggregation?: string }[];
           dimensionRefs: { dimensionId: string; fkName?: string }[] }[];
  dimensions: { id: string; name: string; scd?: 0 | 1 | 2; conformed?: boolean;
                surrogateKey: string; attributes: { id: string; name: string; type: PhysicalType }[];
                hierarchies?: { name: string; levels: string[] }[] }[];
}

interface Diagram {
  id: string; name: string; model: "er" | "relational" | "star";
  viewport: { x: number; y: number; zoom: number };
  nodes: { elementId: string; x: number; y: number; w?: number; h?: number; collapsed?: boolean }[];
  edges: { elementId: string; waypoints?: { x: number; y: number }[] }[];
  notes?: { id: string; x: number; y: number; text: string }[];
}
```

Ejemplo mínimo (fragmento):

```json
{
  "format": "dbmodeler-project", "formatVersion": "1.0.0",
  "project": { "id": "01J...", "name": "Tienda", "locale": "es",
               "createdAt": "2026-12-02T10:00:00Z", "updatedAt": "2026-12-02T10:30:00Z" },
  "models": { "er": {
    "entities": [
      { "id": "e1", "name": "Cliente", "weak": false, "attributes": [
        { "id": "a1", "name": "id_cliente", "kind": "simple", "isKey": true,
          "isUnique": false, "isMultivalued": false, "isOptional": false } ] },
      { "id": "e2", "name": "Pedido", "weak": false, "attributes": [] } ],
    "relationships": [
      { "id": "r1", "name": "realiza", "attributes": [], "ends": [
        { "entityId": "e1", "min": 0, "max": "N" },
        { "entityId": "e2", "min": 1, "max": 1 } ] } ] } },
  "diagrams": [ { "id": "d1", "name": "Principal", "model": "er",
                  "viewport": { "x": 0, "y": 0, "zoom": 1 }, "nodes": [], "edges": [] } ]
}
```

### 8.3 Importación segura y compartición

1. Límite de tamaño (p. ej. 5 MB), análisis con `JSON.parse` y **validación estructural con un esquema** (Valibot o Zod; exportar también JSON Schema para documentación).
2. Comprobaciones semánticas: ids únicos, referencias existentes, sin ciclos imposibles, límites de elementos.
3. Saneamiento: nombres tratados como texto (nunca como HTML), rechazo de claves `__proto__`/`constructor`.
4. **Migración** automática desde versiones anteriores, previa copia de seguridad.
5. Política de conflicto: al importar un proyecto con id existente, preguntar *Reemplazar* / *Importar como copia* (nuevo id).
6. Compartir: archivo (principal) y enlace con fragmento `#/import?d=<datos comprimidos en base64url>`; los datos no se envían a ningún servidor.
7. `integrity.hash` opcional para detectar corrupción accidental (no es una firma de autenticidad).

## 9. Almacenamiento local

| Tecnología | Uso | Detalle |
| --- | --- | --- |
| **IndexedDB** (vía Dexie) | Proyectos, diagramas, instantáneas, miniaturas | Tablas `projects` (id, name, updatedAt), `snapshots` (id, projectId, createdAt), `thumbnails` (projectId, blob); el documento del proyecto se guarda como objeto completo y se indexa solo lo necesario para listar |
| **localStorage** | Preferencias pequeñas y síncronas | `dbm:theme`, `dbm:locale`, `dbm:lastProjectId`, `dbm:ui` (paneles); nunca contenido de proyectos |
| **Cache Storage** | PWA | Recursos estáticos |

Buenas prácticas: solicitar `navigator.storage.persist()` y mostrar el uso con `navigator.storage.estimate()`; avisar al acercarse a la cuota; sincronizar varias pestañas con `BroadcastChannel` o consultas vivas de Dexie para evitar sobrescrituras; recordar que IndexedDB puede borrarse (modo privado, limpieza del navegador), por lo que se ofrece **copia de seguridad** exportable con recordatorios periódicos.

**Nota (14.10):** el JSON del proyecto guarda la configuración y el modelo; el SQL generado se guarda aparte, como salida propia, en IndexedDB (tabla `sqlOutputs`) y se puede descargar como `.sql`.

## 10. Bibliotecas investigadas

Leyenda: ✅ comprobado en esta investigación con fuentes consultadas; ⚠️ propuesta basada en conocimiento previo que debe verificarse (versión, mantenimiento, licencia) antes de fijarla. Las versiones se deben fijar con `npm view` el día de arranque.

### 10.1 Editor de diagramas

| Opción | Veredicto | Notas |
| --- | --- | --- |
| **Vue Flow** (`@vue-flow/core` + `background`, `controls`, `minimap`, `node-resizer`, `node-toolbar`) | **Recomendada** ✅ | Nativa de Vue 3 y TypeScript, licencia MIT, nodos y aristas como componentes Vue (ideal para tabla con filas y un *handle* por columna), zoom/desplazamiento con d3-zoom, minimapa y controles. Última versión publicada observada: 1.48.x (enero de 2026). No incluye auto-layout: se integra aparte. Las aristas con marcadores *crow's foot* se implementan como aristas y marcadores SVG personalizados |
| AntV X6 | Alternativa ✅ | Muy completa para edición (SVG/HTML), pero con ecosistema Vue menos directo y documentación mayormente en chino |
| JointJS (núcleo libre) | Alternativa ✅ | Madura y sólida; varias funciones avanzadas pertenecen a la edición comercial; integración con Vue manual |
| GoJS | Descartada ✅ | Licencia comercial |
| maxGraph / Konva (`vue-konva`) / Rete | Descartadas ⚠️ | maxGraph, API de bajo nivel; Konva, *canvas* sin accesibilidad nativa; Rete, orientada a grafos de flujo de datos |

**Riesgos con Vue Flow:** accesibilidad de teclado y foco en nodos personalizados (verificar opciones de a11y de la versión usada); enrutado de aristas ortogonales (usar `smoothstep` o aristas propias); rendimiento con muchos nodos (usar `onlyRenderVisibleElements` y nodos ligeros).

### 10.2 Auto-organización

| Opción | Veredicto | Notas |
| --- | --- | --- |
| **elkjs** | **Recomendada** ✅ | Algoritmos en capas con muchas opciones, útil para ERD (puertos por columna); se puede ejecutar en *Web Worker* |
| `@dagrejs/dagre` | Alternativa sencilla ✅ | Es el ejemplo oficial de Vue Flow; una discusión del proyecto señala que Dagre no se mantiene activamente; versiones 1.0.1+ traen tipos |

### 10.3 Persistencia

| Opción | Veredicto | Notas |
| --- | --- | --- |
| **Dexie.js 4.x** | **Recomendada** ✅ | Envoltorio de IndexedDB con consultas encadenables, transacciones simples, esquema versionado, licencia Apache-2.0, ampliamente usada. *Dexie Cloud* (sincronización) es opcional y no se necesita |
| `idb` | Alternativa ✅ | Muy ligera y cercana a la API nativa; más código manual |
| `localforage` | Descartada ✅ | Poco mantenimiento reciente |
| VueUse (`useStorage`, `useDark`, `useColorMode`) | Complemento ⚠️ | Para preferencias en localStorage y tema |

### 10.4 SQL y transformación de esquemas

| Biblioteca | Rol | Notas |
| --- | --- | --- |
| **Adaptadores propios (TS puro)** | Núcleo: interfaz `SqlDialectAdapter` | Ver 7.5 y 14.9 |
| **`@dbml/core`** (v10.x) ✅ | Motor auxiliar candidato para MySQL, PostgreSQL y Oracle (modelo → DBML → SQL) y para importar/exportar DBML | Apache-2.0. Exporta a PostgreSQL, MySQL, MSSQL y Oracle; no documenta SQLite. Pesada (gramáticas ANTLR): carga diferida |
| **Kysely** (constructor de esquemas + `DummyDriver`) ⚠️ | Motor auxiliar candidato para PostgreSQL, MySQL y SQLite | Funciona en el navegador para compilar SQL sin conexión (comprobado con consultas); falta verificar que el constructor de esquemas compila DDL completo en los tres. No soporta Oracle |
| **Knex** ✅ | Descartado para el paquete final | Multidialecto, con Oracle, pero su versión de navegador se describe como orientada al aprendizaje; solo como referencia en pruebas |
| **`sql-formatter`** ✅ | Formateo del SQL generado | Dialectos incluidos: PostgreSQL, MySQL, MariaDB, SQLite, PL/SQL (Oracle) y otros. Su autor lo declara en modo mantenimiento |
| `node-sql-parser` ⚠️ | Validar sintaxis del DDL en pruebas y en el visor | Verificar cobertura de DDL por dialecto |
| `sql.js` (SQLite WASM) / PGlite (PostgreSQL WASM) ⚠️ | v2: ejecutar el DDL de SQLite y PostgreSQL en el navegador para validarlo | Aumenta tamaño; carga diferida y opcional |

### 10.5 Exportación de imagen

| Opción | Veredicto | Notas |
| --- | --- | --- |
| **`html-to-image`** ✅ | **Recomendada para PNG/SVG** | Convierte un nodo del DOM a PNG/SVG. **Precaución:** el ejemplo oficial de React/Svelte Flow fija la versión **1.11.11** porque versiones posteriores presentaban fallos de exportación; fijar la versión y cubrir con prueba visual |
| Exportación SVG propia | Alternativa para v1.0 | Serializar el SVG de aristas y nodos con estilos incrustados; más control y mejor calidad vectorial |
| `jspdf` / impresión del navegador ⚠️ | PDF | Evaluar *print stylesheet* antes que añadir una biblioteca |

Se debe exportar el área del contenido (cálculo de *bounds* de Vue Flow), ocultando controles y minimapa mediante filtro, y esperar a que las fuentes estén cargadas.

### 10.6 Editor de código (visor SQL)

| Opción | Veredicto | Notas |
| --- | --- | --- |
| **CodeMirror 6** (`@codemirror/lang-sql`, `vue-codemirror`) | **Recomendada** ✅ | Modular y ligera; incluye definiciones de dialecto SQL; los casos de migración publicados desde Monaco (Sourcegraph, Replit) citan grandes reducciones de tamaño |
| Monaco | Descartada ✅ | Aproximadamente 1 MB o más; innecesaria para un visor/editor de DDL |
| Shiki / Prism ⚠️ | Alternativa para solo lectura | Resaltado estático |

### 10.7 Núcleo del ecosistema Vue, UI y calidad

Las versiones mayores cambian con rapidez: fuentes de terceros consultadas (noviembre de 2026) indican Vue 3.5.x estable con Vue 3.6 (Vapor) en candidatas a versión, Pinia 4, Vue Router 5, Vite 8 y Vitest 4.x/5; también se señala que `vue-tsc` aún puede no soportar TypeScript 7. **Decisión:** partir de la plantilla oficial `create-vue` y fijar las últimas versiones estables que compartan compatibilidad; no adoptar candidatas a versión.

| Área | Elección | Estado |
| --- | --- | --- |
| Framework | Vue 3.5+ (Composition API, `<script setup lang="ts">`, `useTemplateRef`) | ✅ |
| Build | Vite (plugin `@vitejs/plugin-vue`) | ✅ |
| Estado | Pinia (*setup stores*) | ✅ |
| Rutas | Vue Router | ✅ |
| Pruebas | Vitest + `@vue/test-utils`; Playwright para E2E; `fast-check` para pruebas basadas en propiedades | ✅ / ⚠️ |
| Estilos | Tailwind CSS v4 con `@tailwindcss/vite` y configuración CSS-first (`@theme`, `@custom-variant dark`) | ✅ |
| Componentes accesibles | **Reka UI** (primitivas sin estilo, 55+ componentes) con **shadcn-vue** (componentes copiados al proyecto; soporta Tailwind v4 y OKLCH) | ✅ |
| Iconos | `lucide-vue-next` | ⚠️ |
| i18n | `vue-i18n` | ✅ (usado en plantillas modernas con Pinia y Vitest) |
| Validación de esquema | Valibot (ligero) o Zod | ⚠️ |
| Identificadores | `uuid` v7 o `ulid` | ⚠️ |
| Compresión para enlaces | `fflate` o `lz-string` | ⚠️ |
| Utilidades | VueUse; `clsx` + `tailwind-merge` (`cn()`) | ✅ / ⚠️ |
| Calidad | ESLint, Prettier, `vue-tsc`, Husky/lint-staged, GitHub Actions | ✅ |
| PWA | `vite-plugin-pwa` | ⚠️ |

## 11. Estrategia de pruebas

- **Dominio (unitarias):** una batería de *fixtures* ER → relacional esperado por cada regla de la tabla 3.6 (*golden tests*); SQL esperado por dialecto con *snapshots*; migraciones de formato con archivos de versiones antiguas.
- **Propiedades:** para cualquier ER válido, la conversión es idempotente, toda FK referencia una PK/única existente y el orden topológico respeta las dependencias.
- **Componentes:** nodos, paneles, atajos y accesibilidad (roles/ARIA).
- **E2E (Playwright):** flujo completo de 8 pasos, exportar PNG (comparación visual con tolerancia), importar/exportar proyecto, autoguardado y recarga, tema claro/oscuro, teclado.
- **Validación del SQL:** en CI, ejecutar el DDL generado contra MySQL, MariaDB, PostgreSQL, SQLite y Oracle (contenedores; SQLite en el propio proceso) para garantizar que es válido.

## 12. Criterios de aceptación (verificables)

1. **Dado** un lienzo vacío, **cuando** el usuario crea la entidad «Cliente» con el atributo clave `id_cliente`, **entonces** aparece en el panel de propiedades y en el JSON del proyecto con un id estable.
2. Los siete tipos de atributo (simple, clave, único, multivalorado, derivado, compuesto, opcional) se pueden asignar y combinarse donde tenga sentido, con representación distinta en ambas notaciones.
3. Las cuatro combinaciones de (mín,máx) se pueden fijar en cada extremo y se dibujan con los símbolos *crow's foot* correctos.
4. **Dado** un ER con Cliente (0,N) —realiza— (1,1) Pedido, **cuando** se pulsa «Convertir», **entonces** el relacional contiene `Pedido.cliente_id` `NOT NULL` con FK a `Cliente.id_cliente`.
5. Una relación N:M genera una tabla intermedia con PK compuesta y las dos FK; una entidad débil genera PK compuesta con `ON DELETE CASCADE`.
6. La conversión es idempotente: ejecutarla dos veces sin cambios no altera el esquema ni las posiciones.
7. El SQL generado para el ejemplo Cliente/Pedido es válido en cada dialecto elegido (MySQL/MariaDB, PostgreSQL, SQLite y Oracle) y respeta el orden de creación.
8. El SQL se puede copiar y descargar como `.sql` y `.txt`.
9. El PNG exportado contiene todo el diagrama y ningún control de interfaz, y es legible a 2×.
10. Con el foco en un nodo: `Enter`/`Espacio` lo selecciona, las flechas lo mueven, `Supr` lo elimina, `Esc` cancela una conexión en curso y `Ctrl+Z` revierte la última acción.
11. Tras recargar la página, el proyecto y el tema elegidos se restauran; con tema «Sistema», cambia al cambiar la preferencia del sistema operativo.
12. Un archivo `.dbm.json` exportado se puede importar en otro navegador sin pérdidas; un archivo corrupto o malicioso se rechaza con un mensaje claro y sin romper la aplicación.

## 13. Riesgos

| Riesgo | Decisión y mitigación |
| --- | --- |
| Pérdida de datos por borrado de IndexedDB | Copias exportables, `navigator.storage.persist()`, recordatorios periódicos de copia de seguridad |
| Fallos de `html-to-image` en versiones recientes | **Exportador SVG propio**: se serializa el SVG de nodos y aristas con estilos y fuentes incrustados (data URI); el PNG se obtiene rasterizando ese SVG en un `canvas`. No se depende de `html-to-image`. Prueba visual automatizada en CI |
| Rendimiento con diagramas grandes | Renderizado solo de elementos visibles, nodos ligeros (sin sombras ni animaciones por encima de 300 nodos), *layout* con elkjs en un *Web Worker*, medición de fps en pruebas E2E |
| Diferencias entre dialectos SQL | **Salida elegible entre MySQL/MariaDB, PostgreSQL, SQLite y Oracle.** Adaptadores aislados sobre una interfaz común, motor de generación auxiliar (14.9), matriz de capacidades con avisos por dialecto y pruebas contra los cuatro motores |
| Cambios incompatibles en el ecosistema Vue | Política propia: (1) versiones exactas con *lockfile* y Node fijado en `.nvmrc`/CI; (2) solo versiones estables, nunca candidatas ni *beta*; (3) actualizar una mayor cada vez, en rama aparte, con CI en verde y unas 4 semanas después de su salida; (4) Renovate agrupa las actualizaciones menores; (5) Vue Flow queda detrás de una capa propia `CanvasAdapter` y el dominio no importa Vue, de modo que cambiar de biblioteca o de versión no toca la lógica |
| Accesibilidad del lienzo | Navegación por teclado propia y **vista de árbol** accesible (lista alternativa de elementos) en v1.0: roles `tree`/`treeitem`, edición completa desde ella (crear, renombrar, conectar mediante diálogo, eliminar) y selección sincronizada con el lienzo |
| Licencias de dependencias | El proyecto es MIT: revisar en CI que las dependencias tengan licencias compatibles |

## 14. Decisiones adoptadas

Estas decisiones responden a las preguntas abiertas de la versión 0.2 y **prevalecen** sobre cualquier texto anterior que las contradiga.

| # | Tema | Decisión | Impacto en la especificación |
| --- | --- | --- | --- |
| 1 | Nombre, licencia y repositorio | «DBModeler» es definitivo; licencia MIT, gratuita, con repositorio público en GitHub | Añadir `LICENSE`, `README`, `CONTRIBUTING` y plantillas de incidencias; comprobar licencias de dependencias |
| 2 | Público del MVP | Profesorado y alumnado de ciclos formativos de grado superior y de universidad | Terminología académica en español e inglés; ejemplos de ese nivel; MySQL/MariaDB como sistema de referencia |
| 3 | Modo docente | No. Todas las personas usan las mismas funciones | Se elimina RF-VAL-04 y el campo `exercise` del formato; se mantienen plantillas y ejemplos |
| 4 | Notación | **Chen clásico extendido** (con jerarquías) como modelo y notación por defecto, mantenido por motivos didácticos. Los símbolos pueden incluirse o convertirse a una notación más moderna mediante perfiles; importación y exportación de **UML de clases** | Perfiles de notación (14.11); UML en v1.1 (14.4); la especialización/generalización (ISA) pasa a v1.0 |
| 5 | Conversión sobre un relacional editado | **Siempre regenerar**, con vista previa | Se elimina la opción de fusionar (RF-CONV-02); se conservan las posiciones; instantánea automática antes de regenerar |
| 6 | Estrategia 1:1 e ISA | Valores por defecto fijados (14.2); **elegibles por relación** | Campo `mapping` por relación y por jerarquía |
| 7 | Claves | **Ajuste global** «natural / sustituta», sobrescribible por entidad | Nuevo ajuste `keyStrategy` |
| 8 | Tipos físicos | La persona selecciona un tipo portable del catálogo; se traduce al dialecto elegido (MySQL/MariaDB como referencia) y puede sobrescribirse el tipo nativo | Selector con parámetros (longitud, precisión); mapeo por dialecto en 14.3 |
| 9 | ENUM, JSON, generadas, particiones | `ENUM` y `JSON`: sí (v1.0). Columnas generadas: sí (v1.0), para atributos derivados. Particiones: no | Ver 14.3 |
| 10 | Alojamiento | GitHub Pages | *Hash history*, `base` de Vite y despliegue con GitHub Actions (14.5) |
| 11 | Móvil | Compatibilidad **con limitaciones** | Ver 14.6 |
| 12 | Bibliotecas pesadas | Se aceptan de forma diferida y opcional | Carga dinámica (`import()`) solo al usarlas |
| 13 | Importar DDL pegado | Sí, en v1.1 | Ver 14.7 |
| 14 | Accesibilidad formal | Sin requisito normativo; se aplican buenas prácticas | Sin certificación; vista de árbol y teclado se mantienen por usabilidad |
| 15 | Sincronización o colaboración | No se prevé | Se retira de la hoja de ruta; los ids estables se mantienen por su bajo coste |

### 14.1 Chen extendido: elementos soportados

- Entidades regulares y débiles (rectángulo simple y doble), relaciones (rombo) y relaciones de identificación (rombo doble).
- Atributos como elipses: simple, clave (subrayado), único, multivaluado (elipse doble), derivado (línea discontinua), compuesto (con subatributos) y opcional.
- Atributos de relación, roles en los extremos y relaciones reflexivas y n-arias.
- Cardinalidad (1, N) y participación total (línea doble) o parcial (línea simple); equivalente al par (mín, máx) del modelo.
- Especialización/generalización (círculo con `d` disjunta u `o` solapada, y línea doble si es total) como extensión de Chen. Las categorías (unión) quedan para una versión posterior.
- Cambio de notación en un clic: el modelo no cambia, solo la vista (sección 4.1).

### 14.2 Valores por defecto de la conversión

| Caso | Valor por defecto | Alternativas (elegibles por relación) |
| --- | --- | --- |
| Relación 1:1 | Clave foránea con `UNIQUE` en el lado de participación total; si ambos son totales o ambos parciales, en la entidad con menos atributos | Fusionar en una sola tabla; clave foránea en el otro lado |
| ISA (especialización) | **Tabla del supertipo + una tabla por subtipo**, con la PK del subtipo como FK a la del supertipo. Es la más fácil de explicar y no genera nulos | **Tabla única** con atributo discriminador; **tablas solo para subtipos concretos** (solo si la especialización es total y disjunta) |
| Claves | Según el ajuste global: **natural** (usa el identificador del ER) o **sustituta** (`id` autoincremental, con el natural como `UNIQUE`) | Sobrescribir por entidad |
| Atributo derivado | No se almacena | Columna generada (`VIRTUAL` o `STORED`) si el usuario indica la expresión |

### 14.3 Catálogo de tipos portables y mapeo por dialecto

La persona elige un **tipo portable** (con sus parámetros) y el adaptador del dialecto elegido lo traduce. MySQL/MariaDB sirve de referencia de nombres. Se puede **sobrescribir el tipo nativo** por dialecto cuando haga falta. Las traducciones son una propuesta: **verificar** contra la documentación de cada versión antes de implementar.

| Tipo portable | MySQL/MariaDB | PostgreSQL | SQLite | Oracle |
| --- | --- | --- | --- | --- |
| Entero pequeño | `SMALLINT` | `SMALLINT` | `INTEGER` | `NUMBER(5)` |
| Entero | `INT` | `INTEGER` | `INTEGER` | `NUMBER(10)` |
| Entero grande | `BIGINT` | `BIGINT` | `INTEGER` | `NUMBER(19)` |
| Decimal(p,s) | `DECIMAL(p,s)` | `NUMERIC(p,s)` | `NUMERIC` | `NUMBER(p,s)` |
| Real | `DOUBLE` | `DOUBLE PRECISION` | `REAL` | `BINARY_DOUBLE` |
| Carácter fijo(n) | `CHAR(n)` | `CHAR(n)` | `TEXT` | `CHAR(n)` |
| Texto variable(n) | `VARCHAR(n)` | `VARCHAR(n)` | `TEXT` | `VARCHAR2(n)` |
| Texto largo | `TEXT` / `LONGTEXT` | `TEXT` | `TEXT` | `CLOB` |
| Booleano | `BOOLEAN` (`TINYINT(1)`) | `BOOLEAN` | `INTEGER` + `CHECK` | `NUMBER(1)` + `CHECK` |
| Fecha | `DATE` | `DATE` | `TEXT` (ISO 8601) | `DATE` |
| Hora | `TIME` | `TIME` | `TEXT` | `VARCHAR2(8)` |
| Fecha y hora | `DATETIME` | `TIMESTAMP` | `TEXT` | `TIMESTAMP` |
| Binario | `BLOB` | `BYTEA` | `BLOB` | `BLOB` |
| JSON | `JSON` | `JSONB` | `TEXT` | `CLOB` + `CHECK (... IS JSON)` |
| Enumerado | `ENUM(...)` | `ENUM` (tipo) o `CHECK` | `CHECK (... IN ...)` | `CHECK (... IN ...)` |

Propuesta por defecto desde el tipo lógico del ER: texto → texto variable(255); entero → entero; decimal → decimal(10,2); fecha → fecha; fecha y hora → fecha y hora; booleano → booleano. Opciones de salida solo para MySQL/MariaDB: `ENGINE=InnoDB` y `utf8mb4`. Particiones fuera de alcance. La matriz de capacidades de 14.9 avisa cuando algo del modelo no existe en el dialecto elegido.

### 14.4 UML de clases: importación y exportación (v1.1)

Requisito **RF-ER-12**: intercambiar modelos con diagramas de clases UML en formato de texto, sin depender de bibliotecas pesadas (**PlantUML** y **Mermaid `classDiagram`**; XMI queda para una versión posterior, a evaluar).

| Elemento ER | Elemento UML |
| --- | --- |
| Entidad | Clase |
| Atributo simple | Propiedad con tipo |
| Atributo clave | Propiedad con estereotipo `«PK»` o `{id}` |
| Atributo multivaluado | Multiplicidad `0..*` |
| Atributo derivado | Propiedad derivada (`/nombre`) |
| Atributo compuesto | Clase de datos asociada por composición |
| Relación binaria | Asociación con multiplicidades (mín..máx) |
| Relación con atributos o N:M | Clase de asociación |
| Entidad débil | Composición con su entidad propietaria |
| Especialización | Generalización |

La exportación es **con pérdidas** en algún caso (p. ej. participación total en Chen) y la interfaz muestra un informe de lo que no pudo representarse. La importación valida el texto y crea entidades y relaciones nuevas, con vista previa.

### 14.5 Alojamiento en GitHub Pages

- Sitio estático servido desde `https://<usuario>.github.io/dbmodeler/`: configurar `base: '/dbmodeler/'` en Vite y usar *hash history* en Vue Router (no hay reescritura de rutas en el servidor).
- GitHub Pages no permite configurar cabeceras HTTP propias: no se pueden usar funciones que requieran aislamiento de origen cruzado; las bibliotecas WASM opcionales deben funcionar sin ello.
- Despliegue con GitHub Actions al fusionar en `main`; vista previa por rama opcional.
- El *service worker* de la PWA debe usar el alcance `/dbmodeler/`; los enlaces para compartir llevan el proyecto en el fragmento (`#`), que no se envía al servidor.

### 14.6 Móvil con limitaciones

| Función | Móvil | Tablet |
| --- | --- | --- |
| Ver, hacer zoom y desplazar | Completo | Completo |
| Seleccionar, renombrar, editar propiedades | Completo (panel inferior) | Completo |
| Mover elementos | Arrastre táctil | Arrastre táctil |
| Conectar elementos | Modo «tocar origen, tocar destino» (sin arrastre fino) | Arrastre o toque |
| Atajos de teclado y paleta de comandos | No aplicable | Con teclado externo |
| Layout automático, exportación y SQL | Completo | Completo |
| Ediciones masivas (selección múltiple, alinear) | No garantizado | Parcial |

La aplicación avisa de las limitaciones en pantallas pequeñas y se prueba con un conjunto de móviles y tablets de referencia.

### 14.7 Importar DDL pegado (v1.1)

- Se acepta texto con `CREATE TABLE`, claves primarias, claves foráneas, `UNIQUE`, índices y `AUTO_INCREMENT` de MySQL/MariaDB; se puede apoyar en el analizador de `@dbml/core` (MySQL) cargado de forma diferida.
- Sentencias no soportadas (procedimientos, *triggers*, vistas, DML) se **ignoran** y se listan en un informe.
- El resultado es un esquema relacional con posiciones automáticas; no hay conexión con ninguna base de datos.

### 14.8 Resumen de cambios de requisitos

| ID | Cambio | Versión |
| --- | --- | --- |
| RF-ER-09 | Chen clásico extendido (con jerarquías) es el modelo y la vista predeterminada; los símbolos pueden incluirse o convertirse a una notación moderna con perfiles (14.11) | MVP: Chen · v1.0: perfiles |
| RF-ER-12 | Importar/exportar UML de clases (PlantUML y Mermaid) | v1.1 |
| RF-ER-08 | Especialización/generalización con las tres estrategias de 14.2 | v1.0 |
| RF-CONV-02 | Solo regenerar, con vista previa e instantánea previa | MVP |
| RF-CONV-04 | Ajustes de claves (natural/sustituta), estrategia 1:1 e ISA, convenciones de nombres | MVP |
| RF-REL-01 | Tipo portable elegido desde el catálogo, traducido al dialecto elegido y sobrescribible por tipo nativo | MVP |
| RF-REL-09 | `ENUM`, `JSON` y columnas generadas | v1.0 |
| RF-SQL-04 | Salida elegible entre MySQL/MariaDB, PostgreSQL, SQLite y Oracle mediante adaptadores y motor de generación auxiliar (14.9) | MVP: MySQL/MariaDB, PostgreSQL, SQLite · v1.0: Oracle |
| RF-CAN-13 | Vista de árbol accesible con edición completa, sincronizada con el lienzo | v1.0 |
| RF-EXP-05 | Diccionario de datos en Markdown y PDF | v1.1 |
| RF-EXP-06 | Exportador SVG propio y PNG derivado de él | MVP |
| RF-SQL-10 | Generación de `INSERT` de ejemplo con datos ficticios | v1.1 |
| RF-CLI-01 | CLI `dbm convert modelo.dbm.json --dialect mysql`, que reutiliza el dominio | v1.1 |
| RF-PRJ-08 | Importar DDL pegado | v1.1 |
| RF-VAL-04 | Eliminado: no hay modo docente | — |

### 14.9 Salida SQL elegible y motor de generación

La persona elige el dialecto de salida entre **MySQL/MariaDB, PostgreSQL, SQLite y Oracle** (Ajustes del proyecto y selector en el visor SQL). Cambiar de dialecto regenera el SQL y muestra avisos si el modelo usa algo que ese dialecto no ofrece. Ningún motor investigado cubre los cuatro dialectos a la vez, por eso se adopta una arquitectura híbrida.

**Matriz de capacidades** (propuesta; **verificar** con la documentación de cada versión antes de implementar):

| Característica | MySQL/MariaDB | PostgreSQL | SQLite | Oracle |
| --- | --- | --- | --- | --- |
| Autoincremental | `AUTO_INCREMENT` | `GENERATED ... AS IDENTITY` | `INTEGER PRIMARY KEY` (+ `AUTOINCREMENT`) | `GENERATED ... AS IDENTITY` (12c o superior) |
| `ON DELETE` en FK | Sí | Sí | Sí, con `PRAGMA foreign_keys = ON` | Solo `CASCADE` y `SET NULL` |
| `ON UPDATE` en FK | Sí | Sí | Sí | No |
| FK añadida con `ALTER TABLE` (ciclos) | Sí | Sí | No: va dentro de `CREATE TABLE` | Sí |
| `CHECK` | Según versión | Sí | Sí | Sí |
| `ENUM` | Tipo nativo | Tipo propio o `CHECK` | `CHECK` | `CHECK` |
| `UNSIGNED` | Sí | No | No | No |
| Columnas generadas | Sí | Sí (`STORED`) | Según versión | Sí (virtuales) |
| Comentarios de tabla/columna | `COMMENT` en la definición | `COMMENT ON` | Comentarios `--` | `COMMENT ON` |
| Longitud máx. de identificador | 64 | 63 | Sin límite práctico | 128 (30 en versiones antiguas) |

**Motores auxiliares investigados** (detalle en 10.4):

| Motor | Dialectos | Valoración |
| --- | --- | --- |
| `@dbml/core` | MySQL, PostgreSQL, Oracle y SQL Server | Candidato principal para tres de los cuatro; no documenta SQLite |
| Kysely (`DummyDriver`) | PostgreSQL, MySQL, SQLite | Candidato para SQLite y para contrastar; sin Oracle; falta verificar el DDL |
| Knex | Los cuatro y más | Descartado para el paquete final (versión de navegador orientada al aprendizaje) |
| Generador propio | Los cuatro | Siempre disponible como alternativa y para lo que el motor no exprese |

**Arquitectura:**

1. Interfaz `SqlDialectAdapter` (`generate(model, options) → { sql, warnings }`), una implementación por dialecto, intercambiables.
2. Cada adaptador puede usar un motor auxiliar (modelo → DBML → SQL) y **posprocesar** lo que DBML no expresa (columnas generadas, `ENGINE`, comentarios didácticos); si el modelo usa algo no expresable, el adaptador cae al código propio.
3. El ajuste `sql.engine` (`auto`, `dbml`, `native`) permite elegir; por defecto `auto`.
4. Los motores auxiliares se cargan de forma diferida.

**Prueba de concepto (1 semana) antes de decidir.** Modelos de prueba: Cliente/Pedido, N:M con atributos, entidad débil, especialización con tabla de supertipo, `ENUM`, columna generada y FK cíclica. Criterio propuesto por dialecto: el SQL se ejecuta sin retoques en el motor real y el posprocesado afecta a pocos casos; si no, se usa el generador propio para ese dialecto.

### 14.10 Persistencia: JSON de proyecto y SQL guardado

El **JSON** (`.dbm.json`) contiene la **configuración y definición del proyecto**: modelos, diagramas, ajustes y perfil de notación. El **SQL** generado se **guarda como salida propia**, separada del JSON.

| ID | Requisito | Versión |
| --- | --- | --- |
| RF-SQL-11 | Cada vez que se genera o se pide «Guardar», la salida se almacena en IndexedDB (tabla `sqlOutputs`: id, proyecto, dialecto, opciones, contenido, hash del modelo, fecha) | MVP |
| RF-SQL-12 | Indicador de salida **desactualizada** cuando cambia el modelo (comparando el hash) y botón para regenerar | MVP |
| RF-SQL-13 | Una salida por dialecto y proyecto, más historial de las últimas 10 y opción «Guardar como versión» con nombre | v1.0 |
| RF-SQL-14 | Descargar la salida como `.sql` o `.txt` y copiarla | MVP |
| RF-PRJ-04 | El JSON **no incluye SQL por defecto**; opción «Incluir salidas SQL» al exportar. Al importar, el SQL se regenera si no viene incluido o su hash no coincide | MVP |
| RF-PRJ-09 | Exportar un paquete `.zip` con el JSON y los `.sql` de cada dialecto | v1.1 |

El SQL guardado es de solo lectura; para conservar variantes se usan las versiones con nombre.

```ts
interface SqlOutput {
  id: string; projectId: string; name: string;
  dialect: "mysql" | "postgres" | "sqlite" | "oracle";
  options: { quoteIdentifiers: boolean; keywordCase: "upper" | "lower";
             comments: boolean; engine: "auto" | "dbml" | "native" };
  modelHash: string;      // SHA-256 del modelo relacional usado
  generatedAt: string;    // ISO 8601 UTC
  sql: string;
}
```

### 14.11 Notación: Chen clásico extendido como modelo, símbolos intercambiables

**Principio:** el modelo conceptual es **siempre Chen clásico extendido, con jerarquías** (especialización/generalización), por motivos didácticos. Lo que cambia es la **proyección visual**: un *perfil de notación* sustituye símbolos y disposición sin tocar el modelo. Es no destructivo y reversible.

**Perfiles incluidos:**

| Perfil | Descripción |
| --- | --- |
| `chenClassic` (predeterminado) | Símbolos de Chen clásico, con elipses, rombos y jerarquías |
| `chenModern` | Misma estructura de Chen con símbolos actualizados (cabeceras, iconos, líneas más claras) |
| `crowsFoot` | Atributos dentro de la entidad y cardinalidad con patas de gallo |
| `uml` | Estilo de diagrama de clases |

**Correspondencia de símbolos:**

| Concepto | Chen clásico | Perfil moderno (Chen modernizado / patas de gallo) | UML |
| --- | --- | --- | --- |
| Entidad | Rectángulo | Rectángulo con cabecera / tabla con atributos dentro | Clase |
| Entidad débil | Rectángulo doble | Borde doble o icono de dependencia | Composición |
| Atributo | Elipse | Chip o fila bajo el nombre | Propiedad |
| Clave | Subrayado | Subrayado e icono de llave | `{id}` |
| Multivaluado / derivado / compuesto | Elipse doble / discontinua / con subelipses | Etiquetas o iconos en la fila | `0..*` / `/nombre` / clase de datos |
| Relación | Rombo | Rombo ligero o verbo sobre la línea | Asociación |
| Cardinalidad | `1`, `N` o (mín,máx) junto a la línea | (mín,máx) o patas de gallo | Multiplicidad `0..*` |
| Participación total | Línea doble | Línea gruesa o barra | Mínimo `1` |
| Jerarquía ISA | Círculo con `d` u `o`, línea doble si es total | Triángulo o símbolo de subtipo | Flecha de generalización |

**Reglas:**

1. **Incluir o convertir símbolos.** Se puede cambiar de perfil completo o **mezclar** por categoría (p. ej. estructura de Chen con cardinalidad en patas de gallo) mediante `overrides`. El perfil se fija por proyecto y se puede sobrescribir por diagrama.
2. **Disposición por perfil.** Cada perfil guarda sus propias posiciones; al volver a `chenClassic` se recupera la disposición original. Pasar a un perfil con atributos dentro de la entidad recoloca los nodos automáticamente.
3. **Sin equivalente exacto.** Relaciones n-arias y atributos de relación conservan el rombo (o pasan a clase de asociación en UML) y se muestra un aviso de lo que no se pudo representar igual.
4. **Jerarquías en todos los perfiles.** Especialización/generalización con `d`/`o` y total/parcial forma parte del núcleo desde v1.0 (RF-ER-08 sube de prioridad).
5. **Exportación.** PNG, SVG y PDF respetan el perfil activo; leyenda de símbolos opcional.
6. **Vista doble didáctica** (Chen y moderna lado a lado) como mejora posterior.

| ID | Requisito | Versión |
| --- | --- | --- |
| RF-ER-09 | Cambio de perfil de notación en un clic, sin alterar el modelo | MVP: Chen · v1.0: perfiles |
| RF-ER-13 | Sustitución de símbolos por categoría (`overrides`) y disposición por perfil | v1.0 |
| RF-ER-14 | Leyenda de símbolos y vista doble Chen/moderna | Posterior |

```ts
interface NotationProfile {
  preset: "chenClassic" | "chenModern" | "crowsFoot" | "uml";
  overrides?: Partial<Record<"entity" | "weakEntity" | "attribute" | "key" |
    "relationship" | "cardinality" | "participation" | "isa", string>>;
  showLegend?: boolean;
}
// Diagram añade: notation?: NotationProfile; layouts?: Record<string, { nodes: ...; edges: ... }>
```

## 15. Sugerencias adicionales

- **Plantillas y ejemplos curados** como material docente (v1.0).
- **Modo «paso a paso»** que anima la conversión elemento a elemento (v1.0).
- **Chequeo de normalización** (1FN–BCNF) con dependencias funcionales declaradas (v2.0).
- **Datos de ejemplo** (`INSERT` ficticios) para probar el esquema (v1.1).
- **Vista de árbol accesible** del modelo como alternativa al lienzo (v1.0).
- **Diccionario de datos** exportable en Markdown y PDF (v1.1).
- **Línea de comandos** que reutiliza el dominio: `dbm convert modelo.dbm.json --dialect mysql` (v1.1).

## 16. Plan de implementación sugerido

1. **Fundamentos (1–2 semanas):** plantilla Vite + Vue + TS + Pinia + Router + Tailwind + Vitest; temas claro/oscuro/sistema; CI.
2. **Dominio y formato (2 semanas):** tipos, esquema, validación, migraciones, persistencia Dexie, import/export.
3. **Editor ER (3 semanas):** lienzo Vue Flow, nodos de entidad y relación, cardinalidades, atajos, deshacer/rehacer.
4. **Relacional y conversión (3 semanas):** editor de tablas, FK, reglas de conversión con *golden tests*, vista previa.
5. **SQL y exportación (2 semanas):** adaptadores MySQL/MariaDB, PostgreSQL y SQLite, visor, PNG.
6. **Pulido MVP (1–2 semanas):** accesibilidad, E2E, ejemplos, documentación.
7. **v1.0:** estrella, alternancia Chen/crow's foot, validaciones, i18n, PWA, Oracle, ISA, perfiles de notación, SVG/PDF, vista de árbol.
