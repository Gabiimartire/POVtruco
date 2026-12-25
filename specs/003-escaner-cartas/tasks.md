# Tasks: Escáner de Cartas por Cámara/OCR como Adaptador de Entrada (Fase 3)

**Input**: Design documents from `/specs/003-escaner-cartas/` y ADR en `/docs/decisions/0003-motor-ocr-local-y-fallback.md`
**Prerequisites**: `plan.md` (requerido), `spec.md` (requerido), `research.md`, `data-model.md`, `contracts/scanner-adapter.md`, `quickstart.md`, `.specify/memory/constitution.md` (Principios I–VIII)

**Tests**: Solicitados explícitamente (Principio V, FR-013, `plan.md` y prompt del usuario). Todas las pruebas corren en `node:test` + `node:assert/strict` (`npm test`), manteniendo en verde las 73 pruebas previas (21 suites) y verificando `0` `innerHTML` inseguro, `0` CDNs y `0` envío de frames a terceros.

**Restricciones constitucionales NO NEGOCIABLES**:
- **Prohibido modificar `docs/baseline/` y `src/domain/`** (Principios I y VII, FR-012).
- **`0` dependencias externas** en `package.json`, **`0` CDNs** en `app/index.html`, **`0` envío de frames/telemetría** a terceros (Principios II y VI, FR-008, FR-010).
- **`0` `innerHTML` inseguro** (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, atributos `on*`); usar exclusivamente `crearElemento`/`reemplazarContenido` (`src/ui/dom.js`) y `sanitizarTextoSeguro` (`src/domain/index.js`) (Principio VI, FR-009).

**Organization**: Tareas agrupadas por fases (Setup, Foundational, User Stories US1–US4 por prioridad P1→P4, y Polish/Compuerta Final) para habilitar implementación incremental y validación independiente de cada historia.

## Format: `[ID] [P?] [Story?] Description with exact file path`

- **[P]**: Ejecutable en paralelo (archivos distintos, sin dependencia de tareas incompletas).
- **[Story]**: Etiqueta obligatoria solo en fases de historias de usuario (`[US1]`, `[US2]`, `[US3]`, `[US4]`).

---

## Phase 1: Setup (Verificación de Línea Base y Contratos)

**Purpose**: Confirmar que el repositorio parte limpio, que las 73 pruebas previas están en verde y que los contratos de Fase 2/3 y ADR 0003 están alineados antes de escribir código.

- [X] T001 Verificar línea base ejecutando `npm test` (confirmando 73/73 pruebas previas en verde), `package.json` con `0` dependencias externas y `git diff --name-only docs/baseline/ src/domain/` vacío en el root del repositorio
- [X] T002 [P] Verificar compatibilidad del contrato `HandInputAdapter` y `MesaStore.aplicarEntradaMano` en `src/adapters/mesa-store.js` contra `specs/003-escaner-cartas/contracts/scanner-adapter.md` y `docs/decisions/0003-motor-ocr-local-y-fallback.md` sin alterar `VISTAS_MESA` ni `src/domain/`

---

## Phase 2: Foundational (Módulos Base de Adaptadores — Prerrequisitos Bloqueantes)

**Purpose**: Implementar los tres módulos cohesivos y puros/inyectables de la capa de adaptadores (`camera-controller.js`, `local-ocr-engine.js`, `scanner-normalizer.js`) que bloquean a todas las historias de usuario. Ninguno toca el DOM global directamente ni `src/domain/`.

**⚠️ CRITICAL**: No iniciar las fases de User Stories (US1–US4) hasta completar T003–T005.

- [X] T003 [P] Implementar `crearControladorCamara(deps)` (`CameraController`) en `src/adapters/camera-controller.js`: `estaDisponible()`, `estaActiva()`, `iniciar(opciones)` solicitando `{ video: { facingMode: { ideal: 'environment' } }, audio: false }` solo bajo llamada explícita, `vincularVideo(videoEl)`, `capturarCuadro(videoEl, canvasEl)` devolviendo `CuadroCamara` (`width` entero `> 0`, `height` entero `> 0`, `data` `Uint8ClampedArray` de longitud exacta `width * height * 4`, `capturadoEn` opcional), mapeo seguro de `CodigoErrorCamara` (`'sin-soporte' | 'permiso-denegado' | 'sin-camara' | 'camara-ocupada' | 'error-hardware'`) sanitizado con `sanitizarTextoSeguro`, listener `ended` en tracks para caída en mitad de sesión y método `detener()` síncrono e idempotente que ejecuta `track.stop()` en todos los tracks de `MediaStream` y limpia `videoEl.srcObject = null` + `videoEl.pause?.()`
- [X] T004 [P] Implementar `crearMotorOcrLocal(opciones)` (`OcrEnginePort`) en `src/adapters/local-ocr-engine.js`: propiedades de solo lectura `nombre` y `esLocal: true`, `disponible()` y `reconocerCuadro(cuadro, opciones)` ejecutando análisis 100% local en memoria sobre `CuadroCamara` (`ImageData` en Canvas 2D: escala de grises, umbralización adaptativa, segmentación de regiones y rasgos de dígito/palo) devolviendo `ResultadoOcrCrudo` (`{ lecturas: readonly LecturaCrudaCarta[], advertencia?: string | null }`), con degradación segura sin excepciones ante cuadros `null` o dimensiones inválidas y `0` llamadas de red (`fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`)
- [X] T005 [P] Implementar `normalizarLecturasEscaner(resultadoCrudo, opciones)` y `extraerCartasParaFallback(candidatos)` en `src/adapters/scanner-normalizer.js`: exportar `UMBRAL_CONFIANZA_DEFECTO = 0.85` y `MARGEN_AMBIGUEDAD_DEFECTO = 0.15`; validar cada `LecturaCrudaCarta` y `AlternativaCruda` estrictamente contra `MAZO_40` usando `normalizarCarta` de `src/domain/index.js` (rechazando `8`, `9`, `0`, `13`, comodines, palos inválidos y strings numéricos); clasificar `confianza` ausente/`null`/`NaN`/`< 0`/`> 1` como `'confianza-ausente'` (`confianza: null`, `requiereRevision: true`), `confianza <= umbralConfianza` como `'confianza-baja'` (`requiereRevision: true`), `alternativasValidas.length >= 1` o brecha `< margenAmbiguedad` como `'ambiguedad-candidatos'` (`esAmbigua: true`, `requiereRevision: true`), colapsar duplicados por `carta.id` conservando mayor confianza (`duplicadosColapsados`, `'duplicado-detectado'`), marcar `candidatos.length > 3` (`excedeTresCartas: true`, todas con `seleccionada: false`, `'mas-de-tres-cartas'`), marcar captura parcial `0–2` (`esCapturaParcial: true`, `'captura-parcial'`), calcular `vistaPreviaLista: candidatos.length === 3 && !requiereConfirmacionExplicita`, sanitizar `textoCrudo`/`advertencia` con `sanitizarTextoSeguro`, congelar todo con `Object.freeze` y limitar `extraerCartasParaFallback` a `0..2` `CartaInput` válidas únicas

**Checkpoint**: Fundación lista (`camera-controller.js`, `local-ocr-engine.js`, `scanner-normalizer.js`). Comienza la implementación de historias de usuario.

---

## Phase 3: User Story 1 - Captura por cámara/OCR validada contra la baraja SSOT de 40 cartas (Priority: P1) 🎯 MVP

**Goal**: Permitir capturar 3 cartas españolas mediante `ScannerHandAdapter` (`HandInputAdapter`), validarlas estrictamente contra la baraja SSOT de 40 cartas (`src/domain/index.js`) y entregarlas a `MesaStore.aplicarEntradaMano` obteniendo evaluación idéntica al selector manual, con vista previa en alta confianza (FR-005).

**Independent Test**: Inyectar un `OcrEnginePort` simulado con 3 cartas válidas distintas (ej. `1` de espada, `7` de oro, `5` de copa) y otro con cartas inválidas (`8`, `9`, comodín, palo inexistente) o duplicadas; comprobar que el adaptador emite `CartaInput[]` normalizado con `numero` entero estricto, rechaza inválidas/duplicadas y al confirmarse produce evaluación bit-a-bit idéntica al selector manual en `MesaStore` sin modificar `src/domain/`.

### Tests for User Story 1 ⚠️

> **NOTE: Escribir primero estas pruebas en `node:test` y verificar que cubran todos los contratos antes/durante la implementación.**

- [X] T006 [P] [US1] Crear pruebas unitarias de `CameraController` (disponibilidad, `getUserMedia` solo bajo demanda con `audio: false` y `facingMode: { ideal: 'environment' }`, `capturarCuadro`, mapeo de `NotAllowedError`/`NotFoundError`/`NotReadableError`/`error-hardware`) en `tests/unit/camera-controller.test.js`
- [X] T007 [P] [US1] Crear pruebas unitarias de `OcrEnginePort` (`esLocal === true`, `disponible()`, análisis sobre `ImageData` sintético, degradación segura ante `null`/dimensiones inválidas y verificación de `0` llamadas de red) en `tests/unit/local-ocr-engine.test.js`
- [X] T008 [P] [US1] Crear pruebas unitarias de validación SSOT contra `MAZO_40` en `tests/unit/scanner-normalizer.test.js` (aceptación de cartas oficiales con `numero` entero estricto; rechazo de `8`, `9`, `0`, `13`, comodines, palos inválidos y strings numéricos `"7"`; colapso de duplicados)
- [X] T009 [P] [US1] Crear pruebas de contrato `ScannerHandAdapter` ↔ `HandInputAdapter` ↔ `MesaStore.aplicarEntradaMano` en `tests/contract/scanner-adapter-contract.test.js` verificando `tipo === 'scanner'`, emisión `{ origen: 'scanner', cartas: CartaInput[3], completa: true }`, evaluación bit-a-bit idéntica a entrada manual (jerarquía `0–13`, envido sin Flor, "a qué mata") y rechazo seguro de manos inválidas

### Implementation for User Story 1

- [X] T010 [US1] Implementar núcleo de `crearAdaptadorEscaner(deps)` (`HandInputAdapter`) en `src/adapters/scanner-hand-adapter.js`: `tipo: 'scanner'`, `disponible()`, `iniciar(onResultado)` (fase `'inactivo'` o `'no-disponible'`, sin abrir cámara automáticamente), `detener()`, `obtenerEstado()` (snapshot inmutable `EstadoSesionEscaner` con `Object.freeze`), `suscribir(listener)`, `activarCamara()`, `procesarCuadro(cuadro)` delegando en `ocrEngine.reconocerCuadro` + `normalizarLecturasEscaner`, y `confirmarLectura()` validando con `validarMano` (`src/domain/index.js`) y ejecutando `camera.detener()` síncrono **antes** de emitir `{ origen: 'scanner', cartas, completa: true }` (depende de T003, T004, T005)
- [ ] T011 [US1] Implementar vista base segura `renderEscanerView(scannerAdapter, estado, acciones)` en `src/ui/views/escaner-view.js` usando exclusivamente `crearElemento`/`reemplazarContenido` (`src/ui/dom.js`): área de `<video>` con guía de encuadre, botón `"Activar cámara"`, botón `"Capturar cartas"`, y vista previa clara en alta confianza (`vistaPreviaLista: true`) con botón directo `"Confirmar y evaluar"` (FR-005) y opción de corregir en un toque (depende de T010)
- [ ] T012 [P] [US1] Añadir botón semántico accesible `"Escanear con cámara"` (`type="button"`, `id="btn-abrir-escaner"`) invocando `acciones.onAbrirEscaner?.()` en `src/ui/views/selector-view.js`
- [ ] T013 [US1] Integrar pantalla `'escaner'` (`#escaner`), instancia/inyección de `crearAdaptadorEscaner` y conexión `scannerAdapter.iniciar((res) => { mostrarEscaner = false; store.aplicarEntradaMano(res); })` en `src/ui/app.js` sin modificar `VISTAS_MESA` en `src/adapters/mesa-store.js` (depende de T010, T011, T012)

**Checkpoint**: User Story 1 (MVP) completamente funcional y testeable de forma independiente: escaneo → normalización SSOT 40 → vista previa/confirmación → evaluación idéntica a manual.

---

## Phase 4: User Story 2 - Confirmación explícita de lectura ante confianza baja, ambigüedad, > 3 cartas, duplicados o captura parcial (Priority: P2)

**Goal**: Bloquear cualquier avance automático y presentar una confirmación explícita clara (no dependiente solo del color) cuando exista confianza `<= 0.85` o ausente, ambigüedad de candidatos, `> 3` cartas en encuadre, duplicados o captura parcial `0–2`, permitiendo corregir, elegir alternativas, seleccionar exactamente 3 o reescanear.

**Independent Test**: Inyectar lecturas simuladas con (a) `confianza === 0.85`, `< 0.85`, `null`/`NaN`, (b) `alternativasValidas` o brecha `< 0.15`, (c) `4+` cartas válidas, (d) duplicados y (e) `0`, `1` o `2` cartas válidas; comprobar que `requiereConfirmacionExplicita === true`, que nunca avanza sin acción explícita y que el jugador puede corregir o seleccionar exactamente 3 cartas válidas antes de confirmar.

### Tests for User Story 2 ⚠️

- [X] T014 [P] [US2] Ampliar `tests/unit/scanner-normalizer.test.js` con casos borde de confirmación explícita: `confianza` ausente/`null`/`NaN`/`< 0`/`> 1` (`'confianza-ausente'`), `confianza === 0.85` y `0.84` (`'confianza-baja'`), `confianza === 0.86` (alta confianza), ambigüedad por `alternativasValidas` o brecha `< 0.15` (`'ambiguedad-candidatos'`), duplicados (`'duplicado-detectado'`), `> 3` cartas (`excedeTresCartas: true`, `seleccionada: false`, `'mas-de-tres-cartas'`), captura parcial `0/3`, `1/3`, `2/3` (`esCapturaParcial: true`, `'captura-parcial'`) y alta confianza `3/3` (`vistaPreviaLista: true`, `requiereConfirmacionExplicita: false`)
- [X] T015 [P] [US2] Crear pruebas unitarias de la máquina de estados y confirmación explícita de `ScannerHandAdapter` en `tests/unit/scanner-hand-adapter.test.js`: `seleccionarAlternativa(indiceCandidato, cartaInput)` (bloqueando duplicados), `alternarSeleccionCandidato(cartaId)` para elegir exactamente 3 entre `> 3` cartas, `descartarCandidato(cartaId)` pasando a captura parcial, `reescanear()`, bloqueo de `confirmarLectura()` si la mano no tiene 3 cartas válidas únicas y flujo de vista previa en alta confianza

### Implementation for User Story 2

- [X] T016 [US2] Completar acciones de confirmación explícita en `src/adapters/scanner-hand-adapter.js`: `seleccionarAlternativa(indiceCandidato, cartaInput)`, `alternarSeleccionCandidato(cartaId)`, `descartarCandidato(cartaId)`, `reescanear()`, cálculo de `motivosRevision`, `descartadasInvalidas`, `cartasValidasParaFallback` y mensajes en español sanitizados con `sanitizarTextoSeguro` (depende de T010, T014, T015)
- [ ] T017 [US2] Completar panel de confirmación explícita en `src/ui/views/escaner-view.js`: indicadores textuales y simbólicos independientes del color (`"Confianza alta"`, `"Confianza baja — revisar"`, `"Lectura ambigua — elegí opción"`, `"Captura parcial: X/3"`, `"Más de 3 cartas — elegí exactamente 3"`, `"Duplicado descartado"`), botones accesibles para elegir entre `alternativasValidas`, toggles `aria-pressed` para seleccionar exactamente 3 cuando hay `> 3` cartas, controles `"Descartar"` / `"Reescanear"` y región `aria-live="polite"` (depende de T011, T016)
- [ ] T018 [P] [US2] Añadir estilos mobile-first accesibles y de alto contraste para `.vista-escaner`, guía visual de encuadre, tarjetas de candidatos, insignias textuales de estado (no dependientes solo del color) y barra de acciones fijas en `app/style.css`

**Checkpoint**: User Stories 1 y 2 operan de forma completa e independiente; ninguna lectura incierta, ambigua, parcial, duplicada o con `> 3` cartas avanza silenciosamente.

---

## Phase 5: User Story 3 - Fallback manual en un toque con liberación síncrona de MediaStream y precarga defensiva (Priority: P3)

**Goal**: Garantizar en todos los estados del escáner un control visible de 1 toque (`"Elegir manualmente"`) que ejecute `camera.detener()` de forma síncrona (`track.stop()` en todos los tracks y `video.srcObject = null`), precargue defensivamente `0–2` cartas válidas únicas en el selector manual y libere la cámara ante cualquier error, navegación o cierre de vista.

**Independent Test**: Accionar `activarFallbackManual()` desde cada fase (`inactivo`, `solicitando-permiso`, `escaneando`, `requiere-confirmacion`, `no-disponible`, `error`) y simular salidas de navegación/pérdida de track; verificar orden estricto (`camera.detener()` invocado síncronamente **antes** de emitir `scanner-fallback`), `track.stop()` ejecutado en todos los tracks y precarga exacta de `0–2` cartas válidas únicas en `MesaStore.seleccionEnCurso` con vista `'selector'`.

### Tests for User Story 3 ⚠️

- [X] T019 [P] [US3] Ampliar `tests/unit/scanner-hand-adapter.test.js` verificando `activarFallbackManual()` desde las 6 fases activas (`inactivo`, `solicitando-permiso`, `escaneando`, `requiere-confirmacion`, `no-disponible`, `error`): orden síncrono garantizado (`camera.detener()` antes de invocar `onResultado`), transición a `'liberado'` y precarga defensiva de `0`, `1` o `2` cartas válidas únicas (nunca `> 2`, nunca duplicadas ni inválidas)
- [X] T020 [P] [US3] Ampliar `tests/unit/camera-controller.test.js` verificando liberación síncrona de `MediaStream` (`track.stop()` en todos los tracks, `video.srcObject = null`, `video.pause()`), idempotencia de llamadas repetidas a `detener()` y liberación automática ante evento `ended` en un track durante el escaneo
- [ ] T021 [P] [US3] Ampliar `tests/contract/scanner-adapter-contract.test.js` verificando integración `ScannerHandAdapter.activarFallbackManual()` → `MesaStore.aplicarEntradaMano` (precarga defensiva de `0–2` cartas válidas únicas en `seleccionEnCurso` y navegación a `'selector'`) y liberación síncrona de cámara en salidas del shell (`irAVista`, `irAInicio`, `hashchange`, `visibilitychange`, `pagehide`, `destruir()`)

### Implementation for User Story 3

- [X] T022 [US3] Implementar `activarFallbackManual()` en `src/adapters/scanner-hand-adapter.js` ejecutando `camera.detener()` de forma síncrona **antes** de construir `{ origen: 'scanner-fallback', cartas: extraerCartasParaFallback(candidatos), completa: false }`, pasar a fase `'liberado'` y emitir el resultado al callback registrado (depende de T010, T019)
- [ ] T023 [US3] Renderizar botón persistente de fallback manual en un toque (`id="btn-fallback-manual"`, texto `"Elegir manualmente"`, `type="button"`) visible sin scroll en todas las fases (`inactivo`, `solicitando-permiso`, `escaneando`, `requiere-confirmacion`, `no-disponible`, `error`) junto con mensajes accesibles en español ante cámara no disponible o permiso denegado en `src/ui/views/escaner-view.js` (depende de T011, T022)
- [ ] T024 [US3] Garantizar invocación síncrona de `scannerAdapter.detener()` en toda salida de la vista escáner (`irAVista`, `irAInicio`, `hashchange`, `pagehide`, `visibilitychange` cuando `document.hidden === true` y `destruir()`) en `src/ui/app.js` (depende de T013, T022)

**Checkpoint**: User Stories 1, 2 y 3 verificables de forma independiente; la cámara siempre se libera de forma síncrona y el fallback manual en 1 toque nunca bloquea al jugador.

---

## Phase 6: User Story 4 - Seguridad anti-XSS, privacidad local (0 CDNs, 0 envío de frames) y núcleo liviano (Priority: P4)

**Goal**: Garantizar mediante pruebas automatizadas y auditoría estática que toda salida OCR/cámara se renderiza como texto plano seguro (`0` `innerHTML` inseguro), que no existen CDNs ni envío de frames a terceros (`0` peticiones de red) y que `package.json` mantiene `0` dependencias externas.

**Independent Test**: Ejecutar `tests/unit/dom-safe.test.js` y las pruebas de seguridad/privacidad en `tests/contract/scanner-adapter-contract.test.js` inyectando payloads XSS (`<img src=x onerror=alert(1)>`, `<script>alert(1)</script>`) en `textoCrudo`/`advertencia`/errores de cámara y auditando el código fuente de `src/ui/`, `src/adapters/`, `app/index.html` y `package.json`.

### Tests for User Story 4 ⚠️

- [ ] T025 [P] [US4] Actualizar la auditoría estática en `tests/unit/dom-safe.test.js` para incluir `src/ui/views/escaner-view.js`, `src/adapters/camera-controller.js`, `src/adapters/local-ocr-engine.js`, `src/adapters/scanner-normalizer.js` y `src/adapters/scanner-hand-adapter.js`, verificando `0` usos de `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` y atributos inline `on*`
- [ ] T026 [P] [US4] Añadir pruebas de contrato de seguridad y privacidad en `tests/contract/scanner-adapter-contract.test.js`: (a) renderizado seguro de `escaner-view.js` con DOM stub frente a payloads XSS (`<img src=x onerror=alert(1)>`, `<script>alert(1)</script>`) en `textoCrudo`, `advertencia` y errores de cámara; (b) verificación estática de `0` primitivas de red/telemetría (`fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`) en los 4 nuevos módulos de `src/adapters/`; (c) verificación de `0` URLs de CDNs externos (`http://`/`https://`) en `app/index.html`; y (d) verificación de `0` dependencias externas en `package.json`

### Implementation for User Story 4

- [ ] T027 [US4] Auditar y reforzar el saneamiento con `sanitizarTextoSeguro` (`src/domain/index.js`) en todo mensaje de estado, `textoCrudo`, `advertencia` y mensaje de error de `DOMException` a través de `src/adapters/camera-controller.js`, `src/adapters/local-ocr-engine.js`, `src/adapters/scanner-normalizer.js`, `src/adapters/scanner-hand-adapter.js` y `src/ui/views/escaner-view.js` (depende de T025, T026)

**Checkpoint**: Cumplimiento verificado de seguridad anti-XSS, privacidad 100% local, `0` CDNs y núcleo liviano.

---

## Phase 7: Polish, Integridad Constitucional y Compuerta Final (`npm test`)

**Purpose**: Verificación transversal de accesibilidad mobile-first, integridad de archivos protegidos (`docs/baseline/`, `src/domain/`), ejecución de la compuerta final `npm test` (73 tests previos + nuevos en verde) y validación visual real.

- [ ] T028 [P] Verificar accesibilidad mobile-first en `app/index.html` y `app/style.css`: `lang="es"`, zoom del navegador habilitado (sin `user-scalable=no` ni `maximum-scale=1.0`), contraste legible sobre fondos oscuros y ausencia de solapamientos en `390×844` (vertical/horizontal) y `1280×800`
- [ ] T029 Ejecutar compuerta de integridad del repositorio con `git diff --name-only docs/baseline/ src/domain/` confirmando salida completamente vacía (`0` archivos modificados en `docs/baseline/` y `src/domain/`)
- [ ] T030 Ejecutar compuerta final automatizada `npm test` (`node --test`) confirmando que las 73 pruebas previas (21 suites) y todas las nuevas pruebas unitarias y de contrato de Fase 3 pasan 100% en verde en `< 3 s`
- [ ] T031 Ejecutar la lista de verificación visual y de red de `specs/003-escaner-cartas/quickstart.md` levantando `npm run dev` en navegador real móvil/escritorio (liberación de cámara `< 1 s` en fallback, precarga `0–2`, evaluación idéntica a manual y `0` frames enviados en DevTools → Network)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: Sin dependencias — inicia de inmediato (`T001`–`T002`).
- **Phase 2 (Foundational)**: Depende de Phase 1 — **BLOQUEA** todas las User Stories (`T003`, `T004`, `T005` pueden ejecutarse en paralelo).
- **Phase 3 (US1 - P1 🎯 MVP)**: Depende de Phase 2 (`T003`, `T004`, `T005`).
- **Phase 4 (US2 - P2)**: Depende de Phase 2 y extiende `scanner-hand-adapter.js` (`T010`) y `escaner-view.js` (`T011`) de US1.
- **Phase 5 (US3 - P3)**: Depende de Phase 2 y extiende `scanner-hand-adapter.js` (`T010`), `escaner-view.js` (`T011`) y `src/ui/app.js` (`T013`).
- **Phase 6 (US4 - P4)**: Depende de las implementaciones previas para auditoría estática y endurecimiento anti-XSS/privacidad (`T025`–`T027`).
- **Phase 7 (Polish & Compuerta Final)**: Depende de completar US1–US4 (`T028`–`T031`).

### Dependency Graph (Módulos Principales)

```text
T001–T002 (Setup)
    ├──► T003 [P] src/adapters/camera-controller.js
    ├──► T004 [P] src/adapters/local-ocr-engine.js
    └──► T005 [P] src/adapters/scanner-normalizer.js
              │
              ▼
         T010 src/adapters/scanner-hand-adapter.js (núcleo US1)
          ├──► T011 src/ui/views/escaner-view.js (base US1) ──► T013 src/ui/app.js (+ T012 selector-view.js)
          ├──► T016 scanner-hand-adapter.js (confirmación US2) ──► T017 escaner-view.js (+ T018 style.css)
          └──► T022 scanner-hand-adapter.js (fallback 1 toque US3) ──► T023 escaner-view.js & T024 app.js
                                                                              │
                                                                              ▼
                                                                   T025–T027 (Seguridad/Privacidad US4)
                                                                              │
                                                                              ▼
                                                                   T028–T031 (Integridad + npm test + QA visual)
```

### Parallel Opportunities

- **Phase 2**: `T003`, `T004` y `T005` operan en 3 archivos independientes dentro de `src/adapters/` y pueden implementarse en paralelo.
- **Phase 3 (US1)**: Todas las pruebas iniciales `T006`, `T007`, `T008` y `T009` son archivos independientes en `tests/` y corren en paralelo; `T012` (`selector-view.js`) es paralelo con `T010`/`T011`.
- **Phase 4 (US2)**: `T014` y `T015` (tests) son paralelos; `T018` (`app/style.css`) es paralelo con `T016`/`T017`.
- **Phase 5 (US3)**: `T019`, `T020` y `T021` (tests en 3 archivos distintos) son paralelos.
- **Phase 6 (US4)**: `T025` y `T026` (auditoría estática y pruebas de privacidad/XSS en archivos distintos) son paralelos.

---

## Parallel Example: Foundational + User Story 1 (MVP)

```bash
# 1. Implementar los 3 adaptadores base en paralelo (Phase 2):
Task T003: "Implementar crearControladorCamara en src/adapters/camera-controller.js"
Task T004: "Implementar crearMotorOcrLocal en src/adapters/local-ocr-engine.js"
Task T005: "Implementar normalizarLecturasEscaner y extraerCartasParaFallback en src/adapters/scanner-normalizer.js"

# 2. Escribir las 4 suites de prueba de US1 en paralelo (Phase 3):
Task T006: "Pruebas unitarias de CameraController en tests/unit/camera-controller.test.js"
Task T007: "Pruebas unitarias de OcrEnginePort en tests/unit/local-ocr-engine.test.js"
Task T008: "Pruebas unitarias de validación SSOT 40 en tests/unit/scanner-normalizer.test.js"
Task T009: "Pruebas de contrato ScannerHandAdapter ↔ MesaStore en tests/contract/scanner-adapter-contract.test.js"
```

---

## Implementation Strategy

### MVP First (Solo User Story 1)

1. Completar Phase 1 (`T001`–`T002`) y Phase 2 (`T003`–`T005`).
2. Completar Phase 3 (`T006`–`T013`).
3. **STOP and VALIDATE**: Ejecutar `npm test` verificando que el adaptador de escáner produce `CartaInput[]` validado contra `MAZO_40` y evalúa idéntico al selector manual sin tocar `src/domain/` ni `docs/baseline/`.

### Incremental Delivery

1. **Setup + Foundational** (`T001`–`T005`) → Adaptadores de cámara, OCR local y normalizador SSOT listos.
2. **+ US1 (MVP)** (`T006`–`T013`) → Captura, vista previa en alta confianza e integración con `MesaStore.aplicarEntradaMano`.
3. **+ US2** (`T014`–`T018`) → Confirmación explícita completa (`<= 0.85`/ausente, ambigüedad, `> 3`, duplicados, parcial `0–2`).
4. **+ US3** (`T019`–`T024`) → Fallback manual en 1 toque, liberación síncrona de `MediaStream` y precarga defensiva `0–2`.
5. **+ US4 + Polish** (`T025`–`T031`) → Blindaje anti-XSS, privacidad local (`0` CDNs, `0` red), integridad y compuerta final `npm test`.
