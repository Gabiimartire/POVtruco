# Tasks: Interfaz de Mesa y Adaptadores de POVtruco (Fase 2)

**Input**: Design documents from `/specs/002-ui-y-adaptadores/` y ADR `docs/decisions/0002-astro-isla-vs-spa.md`  
**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/ui-adapters.md`, `contracts/scanner-extension-point.md`, `quickstart.md`, `.specify/memory/constitution.md` (Principios I–VIII)

**Tests**: INCLUIDOS Y OBLIGATORIOS (FR-015, SC-006 y Principio V de la Constitución). Todas las pruebas corren con `node:test` + `node:assert/strict` (`npm test`) sin dependencias externas.

**Alcance Excluido (NO implementar en esta fase)**:
- Cámara, `getUserMedia`, visión artificial u OCR (reservado para `003-escaner-cartas`; aquí solo contrato `HandInputAdapter` + mock en tests).
- Detección, aviso o cálculo de **Flor**.
- Modalidad de anotador a **15 puntos** y exclusión de cartas propias en "a qué mata".
- `localStorage`, Service Worker/PWA y cualquier modificación dentro de `docs/baseline/`.

**Organization**: Tareas agrupadas por historia de usuario (`US1`–`US4`) en orden de prioridad y dependencias, habilitando implementación y verificación incremental (MVP = US1).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Puede ejecutarse en paralelo (archivos distintos, sin dependencia en tareas incompletas).
- **[Story]**: Historia de usuario a la que pertenece la tarea (`[US1]`, `[US2]`, `[US3]`, `[US4]`).
- Todas las tareas incluyen rutas de archivo exactas desde la raíz del repositorio.

---

## Phase 1: Setup (Infraestructura Local y Estructura de Proyecto)

**Purpose**: Preparar la estructura de directorios de adaptadores/UI y el servidor HTTP estático cero-dependencias para desarrollo y verificación visual en navegador.

- [X] T001 Crear la estructura de directorios `src/adapters/`, `src/ui/views/` y `scripts/`, y verificar precondiciones de Fase 1 ejecutando `npm test` (34 exportaciones en `src/domain/index.js` en verde) y `git status -- docs/baseline/` (salida vacía)
- [X] T002 [P] Implementar servidor HTTP estático mínimo cero-dependencias basado en `node:http` en `scripts/dev-server.mjs` sirviendo la raíz del repositorio (`app/` y `src/`) con encabezados `Content-Type` para `.html`, `.css`, `.js`, `.mjs`, `.png`, `.mp3`, `.wav` y protección contra path traversal
- [X] T003 [P] Agregar el script `"dev": "node scripts/dev-server.mjs"` en `package.json` manteniendo `"type": "module"`, `"test": "node --test"` y `0` dependencias externas

---

## Phase 2: Foundational (Adaptadores Base y Helpers DOM Seguros)

**Purpose**: Infraestructura bloqueante que comparten todas las historias de usuario: persistencia defensiva en `sessionStorage`, controlador defensivo de audio, helpers DOM anti-XSS y store de estado explícito en memoria.

**⚠️ CRITICAL**: Ninguna historia de usuario (`US1`–`US4`) puede completarse hasta finalizar esta fase.

- [X] T004 Implementar adaptador defensivo de persistencia `crearAdaptadorPersistencia(storage)` en `src/adapters/session-storage-adapter.js` exportando `CLAVE_MANO = 'povtruco:v1:mano'` y `CLAVE_ANOTADOR = 'povtruco:v1:anotador'` con métodos `cargarMano()`, `guardarMano(mano)`, `limpiarMano()`, `cargarAnotador()` y `guardarAnotador(estado)` sobre `src/domain/index.js` (`cargarDesdeStorage`, `guardarEnStorage`, `serializarMano`, `deserializarMano`, `serializarAnotador`, `deserializarAnotador`, `crearAnotador`), degradando a `null` / `crearAnotador()` sin lanzar excepciones ante `SecurityError`, `QuotaExceededError`, JSON truncado o datos inválidos
- [X] T005 [P] Implementar controlador defensivo de audio `crearControladorAudio(deps)` en `src/adapters/audio-controller.js` exportando `reproducir(evento, silenciado)` (`evento`: `'sumar' | 'restar' | 'deshacer' | 'reiniciar'` mapeado a `app/sounds/sumarfosforo.mp3`, `quitarfosforo.mp3`, `bajar.wav`, `reset.wav`) y `detenerTodo()`, deteniendo y reiniciando `currentTime = 0` antes de reproducir para evitar superposiciones y absorbiendo rechazos de `Promise.resolve(audio.play()).catch(() => {})`
- [X] T006 [P] Implementar helpers de renderizado DOM seguro anti-XSS en `src/ui/dom.js` exportando `crearElemento(tag, opciones, hijos)` (usando exclusivamente `document.createElement`, `textContent`, `setAttribute` sobre atributos seguros no-evento y `appendChild`) y `reemplazarContenido(contenedor, nodos)` (usando `replaceChildren`), sanitizando textos externos con `sanitizarTextoSeguro` de `src/domain/index.js` y prohibiendo `innerHTML`, `outerHTML`, `insertAdjacentHTML` y `document.write`
- [X] T007 Implementar store de estado explícito en memoria `crearMesaStore(deps)` en `src/adapters/mesa-store.js` (depende de T004, T005) modelando `EstadoMesaUI` congelado (`vistaActiva: 'selector' | 'evaluacion' | 'anotador'`, `seleccionEnCurso` de longitud `0..3` sin duplicados por `carta.id`, `manoConfirmada: Mano | null`, `evaluacion: EvaluacionMano | null`, `cartaInspeccionadaId: string | null`, `anotador: EstadoAnotador`, `aviso: { tipo: 'info' | 'alerta' | 'exito', texto: string } | null`, `audioSilenciado: boolean`), rehidratación defensiva al iniciar y métodos `obtenerEstado`, `suscribir`, `navegarA`, `alternarCartaSeleccion`, `limpiarMano`, `confirmarMano`, `inspeccionarCarta`, `sumarAnotador`, `restarAnotador`, `deshacerAnotador`, `reiniciarAnotador` y `alternarSilencioAudio` consumiendo exclusivamente `src/domain/index.js`

**Checkpoint**: Base lista — los adaptadores de estado, persistencia, audio y helpers DOM seguros están operativos y permiten desarrollar `US1`–`US4`.

---

## Phase 3: User Story 1 - Selección manual de mano y consulta inmediata de evaluación (Priority: P1) 🎯 MVP

**Goal**: Permitir seleccionar manualmente exactamente 3 cartas distintas de la baraja española de 40 cartas, ver de inmediato su jerarquía oficial (`0`–`13`), envido exacto (sin Flor) y consulta "a qué mata" diferenciando explícitamente `mata`, `empata` y `pierde`, dejando listo el contrato `HandInputAdapter` con fallback manual para `003-escaner-cartas`.

**Independent Test**: Ejecutar `npm test` sobre las pruebas de selector manual, evaluación (`0`–`13`, envido sin Flor, `mata`/`empata`/`pierde` en extremos `4` y `1` de espada) y contrato `HandInputAdapter` (`manual`, mock `scanner` y `scanner-fallback`), y validar el flujo completo en `selector-view.js` + `evaluacion-view.js`.

### Tests for User Story 1 ⚠️

> **NOTE**: Escribir estas pruebas primero y verificar que fallen antes de completar la implementación correspondiente.

- [X] T008 [P] [US1] Crear pruebas unitarias del flujo de selector manual y evaluación en `tests/unit/mesa-store.test.js` cubriendo selección `0/3..3/3`, deselección por toggle, rechazo de duplicados y 4ta carta con aviso `"Ya elegiste 3 cartas"`, `limpiarMano`, `confirmarMano` válida e inválida, `inspeccionarCarta` sin recomputar reglas y navegación segura a `'evaluacion'` sin mano cargada
- [X] T009 [P] [US1] Crear pruebas unitarias de formateo de evaluación en `tests/unit/presentation-formatter.test.js` cubriendo `formatearNombreCarta`, `formatearNivelJerarquia` (`0..13`), envido sin Flor (incluyendo 3 cartas del mismo palo con figuras y 3 palos distintos), partición exacta `mata.cantidad + empata.cantidad + pierde.cantidad === 39`, extremos `4` (`mata.cantidad === 0`, `empata.cantidad === 3`, `pierde.cantidad === 36`) y `1` de espada (`mata.cantidad === 39`, `empata.cantidad === 0`, `pierde.cantidad === 0`) y sanitización de payloads XSS
- [X] T010 [P] [US1] Crear pruebas de contrato `HandInputAdapter` hacia `003-escaner-cartas` en `tests/contract/scanner-extension-contract.test.js` verificando: (a) `ManualHandAdapter` (`origen: 'manual'`), (b) mock `scanner` entregando 3 cartas válidas a `MesaStore.confirmarMano`, (c) rechazo seguro ante carta inválida (`8` de oro) o duplicada emitida por mock OCR, y (d) `scanner-fallback` precargando `0..2` cartas válidas únicas en `seleccionEnCurso` y navegando a `'selector'` sin implementar cámara ni OCR

### Implementation for User Story 1

- [X] T011 [P] [US1] Implementar `ManualHandAdapter` (`crearAdaptadorManoManual`) en `src/adapters/manual-hand-adapter.js` cumpliendo la interfaz `HandInputAdapter` (`tipo: 'manual'`, `disponible()`, `iniciar(onResultado)`, `detener()`), exponiendo el catálogo de 40 cartas agrupado por `PALOS` × `NUMEROS_VALIDOS` desde `src/domain/index.js` y emitiendo `ResultadoEntradaMano` (`origen: 'manual'`, `cartas`, `completa`) + soporte de precarga parcial `0..2` para fallback manual
- [X] T012 [P] [US1] Implementar funciones puras de formateo de evaluación (`formatearNombreCarta`, `formatearNivelJerarquia`, `construirVistaEvaluacion`) en `src/adapters/presentation-formatter.js` generando `ModeloVistaEvaluacion` desde `EvaluacionMano` y `cartaInspeccionadaId` (`cartas` con `id`, `etiqueta`, `numero`, `palo`, `peso` `0..13`, `etiquetaNivel`, `categoriaFuerza: 'alta' | 'media' | 'baja'`, `esInspeccionada`; `envido` sin Flor usando `obtenerValorEnvidoCarta` y `evaluacion.envido`; `aQueMata` con grupos explícitos `mata`, `empata`, `pierde` y `etiquetaVacia`)
- [X] T013 [US1] Implementar vista segura del selector manual (`renderSelectorView`) en `src/ui/views/selector-view.js` (depende de T006, T007, T011) mostrando las 40 cartas agrupadas por palo (`oro`, `copa`, `espada`, `basto`), indicador de progreso `0/3..3/3`, alternancia de selección sin duplicados, acciones de **Limpiar** y **Evaluar mano**, sin leer estado del DOM ni usar `innerHTML`
- [X] T014 [US1] Implementar vista segura de evaluación de mano (`renderEvaluacionView`) en `src/ui/views/evaluacion-view.js` (depende de T006, T007, T012) mostrando las 3 cartas con nivel `0`–`13` e indicador textual independiente del color, puntaje exacto de envido sin Flor, selector de carta para "a qué mata" diferenciando explícitamente **Mata**, **Empata** y **Pierde** (incluyendo secciones vacías explícitas en `4` y `1` de espada), y estado vacío accesible con botón de retorno al selector cuando `manoConfirmada === null`

**Checkpoint**: MVP funcional e independientemente verificable — selector manual de 40 cartas, evaluación exacta sin Flor, "a qué mata" con `empata` explícito y contrato de extensión `HandInputAdapter` en verde.

---

## Phase 4: User Story 2 - Anotador interactivo de 0 a 30 con malas, buenas y deshacer (Priority: P2)

**Goal**: Ofrecer un anotador interactivo `0`–`30` para "Nosotros" y "Ellos" con comunicación textual y visual de `malas` (`0`–`15`) y `buenas` (`16`–`30`), fósforos con `alt` descriptivo, victoria en `30`, no-ops seguros y silenciosos en `0` y `30`, deshacer paso a paso y reinicio limpio.

**Independent Test**: Operar el anotador a través de `mesa-store.test.js`, `presentation-formatter.test.js` y `audio-controller.test.js` verificando límites `0`, `15`, `16` y `30`, no-ops silenciosos sin entradas espurias en historial, `deshacer`, `reiniciar`, fósforos con `alt` y audio defensivo.

### Tests for User Story 2 ⚠️

- [X] T015 [P] [US2] Ampliar `tests/unit/mesa-store.test.js` con pruebas del anotador `0..30` cubriendo `sumarAnotador` y `restarAnotador`, transición `15→16` (`malas`→`buenas`) y `16→15` vía `deshacerAnotador`, no-ops en `0` y `30` (sin mutar historial, sin persistir redundantemente ni disparar audio), no-op en `deshacerAnotador` con historial vacío, `reiniciarAnotador` y `alternarSilencioAudio`
- [X] T016 [P] [US2] Ampliar `tests/unit/presentation-formatter.test.js` con pruebas de `construirVistaAnotador` verificando `etiquetaZona` (`"Malas (0–15)"` y `"Buenas (16–30)"`), 3 `cajasFosforos` (`0..5` fósforos por tramo de 15 puntos con rutas `app/img/fosforo0.png`..`fosforo5.png` y `alt` descriptivo), `ganador` en `30`, y flags `puedeSumar`, `puedeRestar` y `puedeDeshacer`
- [X] T017 [P] [US2] Crear pruebas unitarias de reproducción defensiva en `tests/unit/audio-controller.test.js` verificando mapeo de eventos `'sumar' | 'restar' | 'deshacer' | 'reiniciar'`, detención y reinicio `currentTime = 0` ante disparos consecutivos, absorción sin error de promesas rechazadas en `.play()` y silencio absoluto cuando `silenciado === true`

### Implementation for User Story 2

- [X] T018 [US2] Agregar `construirVistaAnotador(estadoAnotador)` y el generador puro de 3 cajas de fósforos (`0..5`) en `src/adapters/presentation-formatter.js` consumiendo `PUNTAJE_MINIMO`, `PUNTAJE_LIMITE_MALAS`, `PUNTAJE_INICIO_BUENAS`, `PUNTAJE_MAXIMO`, `EQUIPOS` y `clasificarZona` de `src/domain/index.js`, emitiendo `ModeloVistaAnotador` (`etiquetaZona`: `"Malas (0–15)"` / `"Buenas (16–30)"`, `cajasFosforos` con `imagen` y `alt` descriptivo, `ganador`, `puedeSumar`, `puedeRestar`, `puedeDeshacer`)
- [X] T019 [US2] Implementar vista segura del anotador (`renderAnotadorView`) en `src/ui/views/anotador-view.js` (depende de T006, T007, T018) renderizando puntajes de Nosotros/Ellos, etiqueta textual de zona (`Malas (0–15)` / `Buenas (16–30)`), 3 imágenes `app/img/fosforo0.png`..`fosforo5.png` con `alt` descriptivo, banner textual de victoria al llegar a `30`, botones `+`, `-`, **Deshacer**, **Reiniciar** y control de silencio de audio con estados `disabled` sincronizados

**Checkpoint**: Anotador `0`–`30` completo, accesible e independientemente verificable sin afectar el flujo de US1.

---

## Phase 5: User Story 3 - Persistencia defensiva, renderizado seguro y continuidad entre vistas (Priority: P3)

**Goal**: Garantizar continuidad de mano y anotador dentro de la sesión vía `sessionStorage` + `src/domain/storage.js`, degradación segura ante datos corruptos/bloqueados, cero vulnerabilidades XSS en toda la capa de UI y montaje desacoplado `mountMesaApp(root, deps)` en `app/`.

**Independent Test**: Ejecutar `tests/unit/session-storage-adapter.test.js` y `tests/unit/dom-safe.test.js` inyectando JSON truncado, `8` de oro, duplicados, puntajes fuera de `0..30`, `SecurityError`/`QuotaExceededError` y payloads `<script>`/`<img onerror=...>`, y validar recargas + navegación por hash en `mountMesaApp`.

### Tests for User Story 3 ⚠️

- [X] T020 [P] [US3] Crear pruebas unitarias de persistencia defensiva en `tests/unit/session-storage-adapter.test.js` verificando lectura/escritura en `povtruco:v1:mano` y `povtruco:v1:anotador`, `limpiarMano()`, degradación segura ante storage ausente (`null`), `SecurityError`, `QuotaExceededError`, JSON truncado, `8` de oro, cartas duplicadas, puntajes `< 0` o `> 30` y payloads XSS
- [X] T021 [P] [US3] Crear pruebas unitarias de renderizado seguro anti-XSS en `tests/unit/dom-safe.test.js` verificando con un stub mínimo de `document` que `crearElemento` y `reemplazarContenido` en `src/ui/dom.js` usan `textContent` y `replaceChildren`, bloquean atributos `on*`/inseguros, neutralizan `<script>`/`<img onerror=...>`, y que ningún archivo en `src/ui/` invoca `innerHTML`, `outerHTML`, `insertAdjacentHTML` o `document.write`

### Implementation for User Story 3

- [X] T022 [US3] Implementar punto de montaje reversible `mountMesaApp(root, opciones)` en `src/ui/app.js` (depende de T006, T007, T013, T014, T019) coordinando `crearAdaptadorPersistencia`, `crearControladorAudio`, `crearMesaStore`, barra de navegación semántica por pestañas (`Selector`, `Evaluación`, `Anotador`), sincronización de hash-routing (`#selector`, `#evaluacion`, `#anotador`) tolerante a accesos directos, región `aria-live="polite"` para avisos sanitizados y función `destruir()` que limpia listeners y detiene audio
- [X] T023 [US3] Reemplazar el punto de entrada legacy en `app/main.js` (depende de T022) para montar `mountMesaApp(document.getElementById('app-root'))` usando ES Modules nativos sin variables globales, sin `innerHTML` y con respaldo automático de `window.sessionStorage`

**Checkpoint**: Persistencia defensiva, renderizado anti-XSS y continuidad de sesión entre vistas y recargas completamente integrados.

---

## Phase 6: User Story 4 - Experiencia mobile-first accesible y shell SPA conforme a ADR 0002 (Priority: P4)

**Goal**: Entregar el shell SPA accesible (`app/index.html` y `app/style.css`) sin CDNs externos, con zoom habilitado, `lang="es"`, contraste legible y limpieza ordenada de páginas legacy en `app/pages/`, cumpliendo `docs/decisions/0002-astro-isla-vs-spa.md` y Principios II, III, IV, VI y VIII.

**Independent Test**: Inspeccionar `app/index.html`, `app/style.css` y `app/pages/` verificando `lang="es"`, ausencia de `user-scalable=no`/`maximum-scale=1.0` y `0` CDNs externos, y validar layout sin solapamientos en móvil (`375×667`) y escritorio (`1280×800`).

### Implementation for User Story 4

- [X] T024 [US4] Actualizar el shell SPA único en `app/index.html` (depende de T023) declarando `<html lang="es">`, `<meta name="viewport" content="width=device-width, initial-scale=1.0">` (zoom habilitado), `0` CDNs externos (eliminando Tailwind Play CDN, SweetAlert2 y Toastify), estructura semántica (`<main id="app-root">`) y carga `<script type="module" src="./main.js">`
- [X] T025 [P] [US4] Implementar estilos mobile-first accesibles en `app/style.css` con custom properties CSS3, Flexbox/Grid, contraste WCAG AA sobre tema oscuro de mesa, blancos táctiles `>= 44×44px`, estados visibles de foco por teclado, e indicadores textuales/visuales independientes del color para `malas`/`buenas`, fuerza de carta (`0`–`13`) y grupos `mata`/`empata`/`pierde`
- [X] T026 [P] [US4] Redirigir de forma segura las rutas HTML legacy en `app/pages/inicio.html` (`../index.html#selector`), `app/pages/cartasElegidas.html` (`../index.html#evaluacion`) y `app/pages/anotador.html` (`../index.html#anotador`), y eliminar los archivos muertos con código legacy/CDNs (`app/pages/anotador.js`, `app/pages/cartasElegidas.js`, `app/pages/style1.css`)

**Checkpoint**: Shell SPA mobile-first accesible listo para uso directo hoy y encapsulable como isla única de Astro en el futuro sin reescribir dominio ni adaptadores.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Verificación integral de regresión, auditoría de cumplimiento constitucional y validación visual real en navegador.

- [X] T027 Ejecutar la suite automatizada completa (`npm test`) confirmando 100% en verde en los tests de Fase 1 (`tests/unit/deck.test.js`, `hierarchy.test.js`, `envido.test.js`, `hand.test.js`, `scoreboard.test.js`, `storage.test.js`, `tests/contract/hand-input-contract.test.js`) y en las 6 suites nuevas de Fase 2 (`session-storage-adapter.test.js`, `mesa-store.test.js`, `presentation-formatter.test.js`, `audio-controller.test.js`, `dom-safe.test.js`, `scanner-extension-contract.test.js`)
- [X] T028 Ejecutar verificación de compuertas constitucionales y de alcance: confirmar `0` usos de `innerHTML`/`outerHTML`/`insertAdjacentHTML` en `src/ui/` y `app/`, `0` CDNs externos en `app/`, ausencia de código de cámara/OCR, Flor o modalidad 15 puntos, y `git status -- docs/baseline/` limpio (sin cambios en `docs/baseline/`)
- [ ] T029 Ejecutar validación visual real en navegador según `specs/002-ui-y-adaptadores/quickstart.md` §3 levantando `npm run dev` y comprobando los Escenarios A (Selector Manual + Evaluación con `empata` explícito), B (Anotador `0`–`30` con `malas`/`buenas`, fósforos con `alt`, `deshacer` y no-ops) y C (Persistencia defensiva y payloads XSS en DevTools) en móvil (`375×667`) y escritorio (`1280×800`)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: Sin dependencias — puede iniciarse de inmediato.
- **Phase 2 (Foundational)**: Depende de Phase 1 (`T001`) — **BLOQUEA** todas las historias de usuario (`US1`–`US4`).
  - Dentro de Phase 2: `T004`, `T005` y `T006` corren en paralelo; `T007` (`mesa-store.js`) depende de `T004` y `T005`.
- **Phase 3 (US1 — P1, MVP)**: Depende de Phase 2 (`T006`, `T007`). Independiente de `US2`, `US3` y `US4`.
- **Phase 4 (US2 — P2)**: Depende de Phase 2 (`T005`, `T006`, `T007`). Puede ejecutarse en paralelo con `US1` salvo por ediciones compartidas en `src/adapters/presentation-formatter.js` y `tests/unit/mesa-store.test.js` (coordinar después de `T008`/`T012`).
- **Phase 5 (US3 — P3)**: Los tests `T020`–`T021` pueden correr tras Phase 2; el montaje `T022` (`src/ui/app.js`) y `T023` (`app/main.js`) dependen de las vistas de `US1` (`T013`, `T014`) y `US2` (`T019`).
- **Phase 6 (US4 — P4)**: `T024` (`app/index.html`) depende de `T023` (`app/main.js`); `T025` (`app/style.css`) y `T026` (`app/pages/`) pueden ejecutarse en paralelo.
- **Phase 7 (Polish)**: Depende de completar Phases 1–6.

### Dependency Graph (Resumen)

```text
Phase 1 (T001–T003)
   └─► Phase 2: T004, T005, T006 (paralelo) ──► T007 (mesa-store.js)
          ├─► US1 (T008–T014): manual-hand-adapter + formatter (eval) + selector-view + evaluacion-view
          ├─► US2 (T015–T019): formatter (anotador) + anotador-view + audio tests
          └─► US3 Tests (T020–T021)
                 │
                 ▼ (con T013, T014, T019 listos)
              US3 Shell Mount (T022 app.js ──► T023 app/main.js)
                 │
                 ▼
              US4 Shell Mobile-First (T024 app/index.html; T025 style.css, T026 app/pages/ en paralelo)
                 │
                 ▼
              Phase 7 Polish & Verificación Real (T027–T029)
```

---

## Parallel Examples

### Parallel Example — Phase 2 (Foundational)

```bash
# Ejecutar en paralelo sobre archivos independientes:
Task: "T004 Implementar src/adapters/session-storage-adapter.js"
Task: "T005 Implementar src/adapters/audio-controller.js"
Task: "T006 Implementar src/ui/dom.js"
# Al completar T004 y T005, continuar con T007 (src/adapters/mesa-store.js)
```

### Parallel Example — User Story 1 (MVP)

```bash
# Tests de US1 en paralelo (TDD):
Task: "T008 Crear pruebas de selector manual en tests/unit/mesa-store.test.js"
Task: "T009 Crear pruebas de evaluación y empata en tests/unit/presentation-formatter.test.js"
Task: "T010 Crear pruebas de contrato HandInputAdapter en tests/contract/scanner-extension-contract.test.js"

# Adaptadores puros de US1 en paralelo:
Task: "T011 Implementar src/adapters/manual-hand-adapter.js"
Task: "T012 Implementar evaluación en src/adapters/presentation-formatter.js"
```

### Parallel Example — User Story 2 (Anotador 0–30)

```bash
# Tests de US2 en paralelo (tras T008/T009):
Task: "T015 Ampliar tests/unit/mesa-store.test.js (anotador 0-30, no-ops, undo)"
Task: "T016 Ampliar tests/unit/presentation-formatter.test.js (construirVistaAnotador)"
Task: "T017 Crear tests/unit/audio-controller.test.js"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Completar **Phase 1 (Setup)** y **Phase 2 (Foundational)**.
2. Completar **Phase 3 (US1)**: selector manual de 3 cartas distintas, evaluación (`0`–`13`, envido sin Flor, `mata`/`empata`/`pierde`) y contrato `HandInputAdapter` con fallback manual.
3. **STOP & VALIDATE**: Correr `npm test` verificando que el MVP de evaluación + contrato de escáner pasa al 100% sin regresiones de Fase 1.

### Incremental Delivery

1. **Setup + Foundational** (`T001`–`T007`) → base desacoplada y testeable en `node:test`.
2. **+ US1 (MVP)** (`T008`–`T014`) → selector manual, evaluación exacta y puente hacia `003-escaner-cartas`.
3. **+ US2** (`T015`–`T019`) → anotador `0`–`30` con `malas`/`buenas`, fósforos con `alt`, `undo` y audio defensivo.
4. **+ US3** (`T020`–`T023`) → montaje `mountMesaApp(root, deps)`, continuidad en `sessionStorage` y blindaje anti-XSS.
5. **+ US4** (`T024`–`T026`) → shell SPA mobile-first accesible (`app/index.html`, `app/style.css`, limpieza de `app/pages/`).
6. **Polish** (`T027`–`T029`) → suite completa en verde, auditoría de `docs/baseline/` intacto y verificación visual real en `375×667` y `1280×800`.

---

## Notes

- Toda lógica de reglas de Truco debe importarse únicamente desde `src/domain/index.js` (SSOT de 34 exportaciones); nunca duplicar pesos, envido ni reglas de anotador en `src/adapters/` ni `src/ui/`.
- Prohibido `innerHTML`, `outerHTML`, `insertAdjacentHTML` y `document.write` en toda la capa `src/ui/` y `app/main.js`.
- Prohibido modificar cualquier archivo en `docs/baseline/`.
- Cámara/OCR (`003-escaner-cartas`), Flor, modalidad a 15 puntos y `localStorage` quedan estrictamente fuera de esta implementación.
