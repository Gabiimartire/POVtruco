# ADR 0002: Arquitectura de Shell UI — Astro (Portal + Isla Única de Mesa) vs. SPA/PWA en ESM Nativo

- **Estado**: Aceptado (reversible)
- **Fecha**: 2026-12-25
- **Especificación asociada**: `specs/002-ui-y-adaptadores/spec.md`
- **ADRs relacionados**: `docs/decisions/0001-dominio-puro-esm-y-node-test.md`
- **Principios constitucionales**: Principios I–VIII (`.specify/memory/constitution.md`)

## Contexto

Con el núcleo puro de dominio (`src/domain/index.js`, 34 exportaciones en ESM nativo, cero dependencias y verificado con `node:test`) ya disponible tras la Fase 1 (`001-dominio-puro-anotador`), la Fase 2 (`002-ui-y-adaptadores`) debe construir la interfaz de mesa real y sus adaptadores:

1. **Selector manual de 3 cartas distintas** (baraja de 40 cartas, jerarquía `0`–`13`, envido sin Flor, consulta "a qué mata" diferenciando `mata`, `empata` y `pierde`).
2. **Anotador interactivo `0`–`30`** (`malas` `0`–`15`, `buenas` `16`–`30`, `deshacer`, `reiniciar` y no-ops seguros en `0` y `30`).
3. **Persistencia defensiva y renderizado seguro** mediante `src/domain/storage.js` (sin `innerHTML` de entradas/storage) y accesibilidad mobile-first (zoom habilitado, `lang="es"`, estados independientes del color).
4. **Preparación limpia para Fase 3 (`003-escaner-cartas`)**, dejando el escáner por cámara/OCR fuera de implementación pero con un contrato/punto de extensión estable.

El baseline histórico en `app/` era una MPA estática con CDNs sin SRI (Tailwind Play CDN, SweetAlert2, Toastify), rutas rotas (`href="#"` al anotador), bloqueo de zoom (`user-scalable=no`) y vulnerabilidades XSS por `innerHTML`. Antes de implementar el nuevo shell de interfaz, la Constitución (Principios III y VIII) y la especificación (FR-012) exigen decidir y documentar explícitamente la arquitectura de contenedor: **Astro (portal/guías + isla única de mesa)** frente a **SPA/PWA**.

## Opciones Evaluadas

### Opción A: Astro (Portal Estático / Guías + Isla Interactiva Única de Mesa)

- **Descripción**: Introducir Astro como generador de sitio estático (SSG) para una portada y futuras páginas editoriales (guías de Truco, reglas, señas/dichos), montando toda la experiencia interactiva de mesa (selector manual, evaluación y anotador) como una única isla cliente (`client:load`) que importa `src/domain/index.js`.
- **Ventajas**:
  - Óptima entrega de contenido editorial/SEO con HTML cero-JS en páginas informativas.
  - Mantiene la interactividad de mesa cohesionada en una única isla sin recargas de página entre selector, evaluación y anotador.
  - Compatible con módulos ESM nativos (`src/domain/`).
- **Desventajas**:
  - Introduce `node_modules`, bundler (Vite), compilador Astro y paso de build obligatorio cuando la Fase 2 **no incluye todavía contenido editorial ni páginas de guías** en alcance.
  - Incrementa la complejidad operativa y de pruebas frente a las necesidades estrictas de Fase 2 (tensión directa con Principio II — YAGNI y Principio III — Evolución tecnológica controlada).

### Opción B: SPA Ligera en HTML5 + CSS3 + ESM Nativo (Preparada para PWA o Encapsulación como Isla Astro) — **Elegida para Fase 2**

- **Descripción**: Construir una aplicación de página única (SPA) estática en ESM nativo (`app/index.html` + `app/style.css` + `src/adapters/` + `src/ui/` consumiendo `src/domain/index.js`), sin bundler ni CDNs externos, con navegación interna accesible por vistas (`selector`, `evaluacion`, `anotador`) y estado explícito en memoria respaldado por `sessionStorage` vía `src/domain/storage.js`. Toda la interfaz de mesa se inicializa a través de un único punto de montaje desacoplado (`mountMesaApp(container, deps)`).
- **Ventajas**:
  - **YAGNI y cero dependencias (Principios II y VI)**: `0` paquetes externos en runtime y build, `0` CDNs sin SRI, ejecución directa sobre cualquier servidor HTTP estático y suite `node:test` en `< 1 s`.
  - **Continuidad de mesa en móvil**: Cambiar entre Selector, Evaluación y Anotador ocurre al instante sin recargas de página ni pérdida de foco/estado, manteniendo además respaldo defensivo en `sessionStorage` ante recargas del navegador.
  - **Reversibilidad garantizada**: Al concentrar el montaje en `mountMesaApp(container, deps)` con módulos ESM puros, la aplicación de mesa es **estructuralmente idéntica a una isla única de mesa**. Si más adelante se adopta Astro, se monta esa misma función dentro de una isla Astro sin reescribir dominio, adaptadores ni vistas.
  - **Camino limpio hacia PWA**: Cuando una especificación y ADR posteriores aprueben modo offline (`Service Worker` + `manifest.webmanifest`) y/o persistencia prolongada (`localStorage`), se añaden de forma aditiva sobre la misma shell SPA.
- **Desventajas**:
  - No genera HTML estático multi-ruta para contenido editorial/SEO sin introducir luego un generador estático (ej. Astro).
  - En Fase 2 no incluye instalación offline (PWA completa) ni `localStorage`, los cuales permanecen deliberadamente fuera de alcance hasta contar con su propia especificación y ADR.

### Opción C: Continuar con MPA Multi-Página Tradicional (Recarga por Vista)

- **Descripción**: Mantener archivos HTML separados (`inicio.html`, `cartasElegidas.html`, `anotador.html`) recargando el documento al cambiar de sección.
- **Desventajas**:
  - Obliga a serializar y rehidratar todo el estado en cada navegación entre vistas, empeorando la latencia percibida en mesa móvil.
  - Duplica shell de navegación, encabezado, estilos y puntos de montaje.
  - Dificulta mantener una única sesión activa cuando en Fase 3 se integre el stream de cámara del escáner con fallback al selector manual.

## Matriz Comparativa

| Criterio Constitucional | Opción A: Astro (Portal + Isla Única) | Opción B: SPA Ligera ESM Nativo (Elegida) | Opción C: MPA Multi-Página |
|---|---|---|---|
| **Simplicidad / YAGNI (Principio II)** | Media (requiere Astro/Vite + `node_modules`) | **Alta** (`0` dependencias, sin build) | Alta, pero duplica shell HTML |
| **Seguridad y CDNs (Principio VI)** | Alta (bundle local) | **Alta** (CSS/JS locales, `0` CDNs) | Media/Alta |
| **Continuidad de estado en mesa (Principio III/IV)** | Alta (isla única) | **Alta** (estado explícito en memoria + `sessionStorage`) | Baja (recarga en cada vista) |
| **Preparación para `003-escaner-cartas`** | Alta | **Alta** (mismo contrato `HandInputAdapter` en memoria) | Baja (pérdida de contexto al navegar) |
| **Contenido editorial / guías SEO futuras** | **Alta** (SSG nativo) | Baja hoy (requiere migración a Astro cuando exista) | Media |
| **Reversibilidad** | Media (desmontar toolchain cuesta más) | **Muy alta** (`mountMesaApp` → isla Astro o PWA aditiva) | Baja |

## Decisión

Para la Fase 2 (`002-ui-y-adaptadores`), se adopta la **Opción B: SPA cliente ligera en HTML5 + CSS3 + ES Modules nativos**, organizada en tres capas estrictamente desacopladas:

1. **Núcleo puro (`src/domain/index.js`)**: Sin cambios funcionales; sigue siendo la única fuente de verdad de las 34 exportaciones de reglas y persistencia.
2. **Adaptadores puros/testeables (`src/adapters/`)**: Estado explícito de mesa, adaptador de entrada de mano (manual en Fase 2 + contrato hacia `003-escaner-cartas`), adaptador de persistencia defensiva sobre `sessionStorage` vía `src/domain/storage.js`, presentadores/formateadores seguros anti-XSS y controlador defensivo de audio.
3. **Shell SPA montable (`app/index.html`, `app/style.css`, `src/ui/`)**: Interfaz mobile-first accesible sin CDNs externos, inicializada mediante `mountMesaApp(root, deps)` con vistas navegables (`selector`, `evaluacion`, `anotador`) y hash-routing tolerante a accesos directos.

Se mantiene la política de persistencia en **`sessionStorage`** (sin `localStorage`) y sin Service Worker/PWA en esta fase, respetando los supuestos de `specs/002-ui-y-adaptadores/spec.md` y el Principio VI.

## Condiciones de Reversibilidad y Evolución Futura

Esta decisión es explícitamente **reversible y no bloqueante**:

1. **Migración a Astro (Portal + Isla Única de Mesa)**: Se activará mediante una nueva especificación y ADR cuando POVtruco incorpore páginas editoriales/estáticas (guías de Truco, catálogo de señas y dichos, tutoriales SEO). En ese escenario, `mountMesaApp(root, deps)` se integrará directamente como la isla interactiva única de mesa (`client:load`), preservando intactos `src/domain/`, `src/adapters/` y `src/ui/`.
2. **Evolución a PWA y/o `localStorage`**: Se activará mediante especificación y ADR dedicados agregando `manifest.webmanifest`, Service Worker para uso offline en mesa y el proveedor `localStorage` inyectado al mismo `StorageAdapter` (sin tocar `src/domain/storage.js`).
3. **Integración de Fase 3 (`003-escaner-cartas`)**: El escáner por cámara/OCR se acoplará en el punto de extensión `HandInputAdapter` definido en `specs/002-ui-y-adaptadores/contracts/scanner-extension-point.md`, entregando una mano estructurada `CartaInput[]` (o activando fallback al selector manual) sin modificar la vista de evaluación ni las reglas de dominio.

## Consecuencias

### Positivas
- Elimina de raíz las dependencias de CDNs sin SRI, el bloqueo de zoom y los vectores XSS de la versión baseline sin introducir complejidad de build prematura.
- Permite probar toda la capa de adaptadores y renderizado seguro con `node:test` en milisegundos y validar la UI real en navegador con un servidor HTTP estático mínimo.
- Mantiene intacta la carpeta `docs/baseline/` y conserva la arquitectura lista tanto para encapsularse en Astro como para evolucionar a PWA.

### Compromisos
- Requiere servir el proyecto vía HTTP local (no `file://`) durante desarrollo y verificación manual para que el navegador resuelva módulos ESM (`<script type="module">`).
- Los archivos HTML legacy de `app/pages/` deberán redirigir o ser reemplazados de forma ordenada en la implementación para que no queden rutas rotas ni código muerto (Principios II y III).
