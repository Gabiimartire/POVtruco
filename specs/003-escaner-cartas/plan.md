# Implementation Plan: Escáner de Cartas por Cámara/OCR como Adaptador de Entrada (Fase 3)

**Branch**: `003-escaner-cartas` | **Date**: 2026-12-25 | **Spec**: [specs/003-escaner-cartas/spec.md](spec.md)

**Input**: Feature specification from `/specs/003-escaner-cartas/spec.md`

## Summary

Integrar la captura de cartas españolas por cámara y reconocimiento óptico local (OCR) como un segundo adaptador de entrada desacoplado (`ScannerHandAdapter`) que implementa el contrato `HandInputAdapter` establecido en Fase 2, produce arreglos estructurados `CartaInput[]` validados estrictamente contra la baraja SSOT de 40 cartas (`src/domain/index.js`) e ingresa al flujo de mesa exclusivamente a través de `MesaStore.aplicarEntradaMano(resultado)`.

La estrategia técnica (documentada en [ADR 0003](../../docs/decisions/0003-motor-ocr-local-y-fallback.md)) define un puerto intercambiable `OcrEnginePort` con un analizador local liviano en Canvas 2D (`0` dependencias externas, `0` peticiones de red, `0` envío de frames a terceros), acoplado a políticas conservadoras de confirmación explícita (confianza `<= 0.85` o ausente, ambigüedad de candidatos, `> 3` cartas en encuadre, duplicados y captura parcial `0–2`), liberación inmediata de `MediaStream` al pasar en 1 toque al selector manual, renderizado DOM seguro sin `innerHTML` y cobertura completa en `node:test`, sin modificar `docs/baseline/` ni `src/domain/`.

## Technical Context

**Language/Version**: JavaScript ES2022+ en ESM nativo (`"type": "module"`), JSDoc para contratos de tipo; Node.js `>= 20.0.0` (verificado en `v24.19.0`).

**Primary Dependencies**: `0` dependencias externas en runtime y desarrollo (`package.json` sin `dependencies` ni `devDependencies`). APIs estándar del navegador en la capa de adaptador/UI: `navigator.mediaDevices.getUserMedia`, `HTMLVideoElement`, `CanvasRenderingContext2D` / `ImageData`.

**Storage**: `sessionStorage` heredado de Fase 2 vía `src/adapters/session-storage-adapter.js` (para mano confirmada y anotador). Los frames de cámara y el estado `EstadoSesionEscaner` viven exclusivamente en memoria volátil y nunca se persisten ni se transmiten.

**Testing**: `node:test` + `node:assert/strict` (`npm test` → `node --test`), manteniendo intactas las 73 pruebas existentes (21 suites) y añadiendo pruebas unitarias y de contrato para cámara, motor OCR local, normalizador SSOT, adaptador de escáner y renderizado anti-XSS.

**Target Platform**: Navegadores modernos en dispositivos móviles (prioridad mobile-first, cámara trasera `facingMode: { ideal: 'environment' }`) y escritorio; servido vía HTTP estático (`scripts/dev-server.mjs`).

**Project Type**: SPA estática cliente ligera en ESM nativo (ADR 0002), con núcleo de dominio puro (`src/domain/`), adaptadores testeables en Node (`src/adapters/`) y vistas DOM seguras (`src/ui/`).

**Performance Goals**: Arranque instantáneo sin descarga de modelos pesados (`< 20 KB` de JS nuevo); captura y confirmación completa de 3 cartas en `< 20 s` en mesa real (SC-001); liberación de cámara y retorno al selector manual en `< 1 s` (SC-003); suite `node:test` completa en `< 3 s`.

**Constraints**:
- **Prohibido modificar `docs/baseline/` y `src/domain/`** (FR-012, Principios I y VII).
- **100% procesamiento local**: prohibido enviar frames, capturas o telemetría a terceros (FR-008, Principio VI).
- **Sin `innerHTML` inseguro**: prohibido `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` y atributos `on*` (FR-009, Principio VI).
- **Sin dependencias pesadas en el núcleo** ni paso de build obligatorio (FR-010, Principios II y III).
- **Zoom habilitado y accesibilidad en español (`lang="es"`)**, sin comunicar estados solo por color (FR-011, Principio IV).

**Scale/Scope**: 4 nuevos módulos de adaptador (`camera-controller.js`, `local-ocr-engine.js`, `scanner-normalizer.js`, `scanner-hand-adapter.js`), 1 nueva vista segura (`escaner-view.js`), integración mínima en `src/ui/app.js`, `src/ui/views/selector-view.js` y `app/style.css`, 1 ADR (`docs/decisions/0003-motor-ocr-local-y-fallback.md`) y 5 nuevos archivos de prueba en `tests/`.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Gate Pre-Diseño | Verificación Post-Diseño | Estado |
|---|---|---|---|
| **I. Exactitud de las Reglas del Truco Argentino** | Toda carta producida por el escáner debe validarse contra `MAZO_40` (`src/domain/index.js`) sin tocar `src/domain/` ni duplicar jerarquía/envido/Flor. | `scanner-normalizer.js` delega exclusivamente en `normalizarCarta` y `validarMano` de `src/domain/index.js`. Ningún archivo de `src/domain/` se modifica. | **PASS** |
| **II. Calidad, Mantenibilidad y Simplicidad (YAGNI)** | Sin dependencias pesadas en el núcleo, SSOT respetada, tipos numéricos estrictos, objetos inmutables (`Object.freeze`). | `0` dependencias nuevas en `package.json`; motor Canvas 2D liviano detrás de `OcrEnginePort`; snapshots inmutables en `EstadoSesionEscaner` y `CandidatoCartaValidado`. | **PASS** |
| **III. Arquitectura y Separación de Responsabilidades** | Adaptadores puros desacoplados del DOM; estado explícito en memoria; evolución respaldada por ADR. | `camera-controller.js`, `local-ocr-engine.js`, `scanner-normalizer.js` y `scanner-hand-adapter.js` corren en Node sin DOM; `escaner-view.js` solo renderiza estado; ADR 0003 documenta la estrategia OCR. | **PASS** |
| **IV. Experiencia de Usuario y Prioridad Móvil** | Mobile-first, `lang="es"`, zoom habilitado, estados independientes del color, fallback manual en 1 toque, verificación visual real. | `escaner-view.js` incluye botón persistente `"Elegir manualmente"`, etiquetas textuales de confianza/ambigüedad/parcialidad, `aria-live="polite"` y guía de verificación visual en `quickstart.md`. | **PASS** |
| **V. Testing Obligatorio (`node:test`)** | Pruebas unitarias y de contrato para SSOT, bordes (`8`, `9`, duplicados, `0–2`, `>3`, umbral `0.85`), cámara y fallback. | 5 suites nuevas en `node:test` + extensión de `dom-safe.test.js`, 100% deterministas con inyección de `CameraController` y `OcrEnginePort`. | **PASS** |
| **VI. Seguridad, Privacidad y Tratamiento de Datos** | Procesamiento 100% local sin envío de frames; cero `innerHTML` inseguro; sanitización con `sanitizarTextoSeguro`. | `OcrEnginePort` opera solo sobre `ImageData` local (`esLocal: true`); `escaner-view.js` usa exclusivamente `crearElemento`/`reemplazarContenido`; prueba estática y de payloads XSS incluida. | **PASS** |
| **VII. Spec-Driven Development y Preservación Baseline** | Trazabilidad desde `spec.md` → `plan.md` → `tasks.md`; `docs/baseline/` intacto. | Todos los requisitos FR-001..FR-013 mapeados a contratos y pruebas; `0` modificaciones en `docs/baseline/`. | **PASS** |
| **VIII. Documentación y Registro de Decisiones (ADR)** | ADR obligatorio en `docs/decisions/` antes de implementar el motor OCR/escáner. | Creado `docs/decisions/0003-motor-ocr-local-y-fallback.md` con contexto, 3 opciones evaluadas, matriz comparativa, decisión y consecuencias. | **PASS** |

**Resultado de Gates**: **APROBADO (8/8 Principios en verde, 0 violaciones)**.

## Project Structure

### Documentation (this feature)

```text
docs/decisions/
└── 0003-motor-ocr-local-y-fallback.md      # ADR: OcrEnginePort + Canvas 2D local + fallback

specs/003-escaner-cartas/
├── spec.md                                 # Especificación funcional (entrada)
├── plan.md                                 # Este plan (/speckit-plan)
├── research.md                             # Decisiones técnicas Phase 0
├── data-model.md                           # Entidades, validaciones y máquina de estados
├── quickstart.md                           # Guía ejecutable de validación
├── contracts/
│   └── scanner-adapter.md                  # Contratos de adaptadores, confirmación y UI
└── tasks.md                                # Salida futura de /speckit-tasks
```

### Source Code (repository root)

```text
app/
├── index.html                              # Sin cambios funcionales (zoom habilitado, lang="es")
└── style.css                               # Estilos mobile-first accesibles para vista escáner

src/
├── domain/                                 # INTACTO — PROHIBIDO MODIFICAR
│   ├── index.js
│   ├── deck.js
│   ├── envido.js
│   ├── hand.js
│   ├── hierarchy.js
│   ├── scoreboard.js
│   └── storage.js
├── adapters/
│   ├── mesa-store.js                       # Existente (reutiliza aplicarEntradaMano sin romper VISTAS_MESA)
│   ├── manual-hand-adapter.js              # Existente (HandInputAdapter manual)
│   ├── session-storage-adapter.js          # Existente
│   ├── presentation-formatter.js           # Existente (reutiliza formatearNombreCarta / sanitizarAvisoUI)
│   ├── audio-controller.js                 # Existente
│   ├── camera-controller.js                # NUEVO: ciclo de vida MediaStream y liberación inmediata
│   ├── local-ocr-engine.js                 # NUEVO: OcrEnginePort local en Canvas 2D (0 deps, 0 red)
│   ├── scanner-normalizer.js               # NUEVO: validación SSOT 40 cartas + reglas confirmación
│   └── scanner-hand-adapter.js             # NUEVO: HandInputAdapter ('scanner' / 'scanner-fallback')
└── ui/
    ├── dom.js                              # Existente (crearElemento, reemplazarContenido anti-XSS)
    ├── app.js                              # ACTUALIZAR: pantalla 'escaner', cableado y detener() al salir
    └── views/
        ├── inicio-view.js                  # Existente
        ├── selector-view.js                # ACTUALIZAR: botón accesible "Escanear con cámara"
        ├── escaner-view.js                 # NUEVO: vista cámara, confirmación explícita y fallback 1 toque
        ├── evaluacion-view.js              # INTACTO
        └── anotador-view.js                # INTACTO

tests/
├── unit/
│   ├── dom-safe.test.js                    # ACTUALIZAR: incluir escaner-view.js y nuevos adaptadores
│   ├── scanner-normalizer.test.js          # NUEVO: SSOT 40, confianza <=0.85, ambigüedad, >3, 0–2, XSS
│   ├── camera-controller.test.js           # NUEVO: getUserMedia bajo demanda, errores y track.stop()
│   ├── local-ocr-engine.test.js            # NUEVO: OcrEnginePort local sobre ImageData sintético
│   └── scanner-hand-adapter.test.js        # NUEVO: máquina de estados, confirmación y fallback 1 toque
└── contract/
    ├── scanner-extension-contract.test.js  # Existente (debe seguir 100% en verde)
    └── scanner-adapter-contract.test.js    # NUEVO: ScannerHandAdapter ↔ HandInputAdapter ↔ MesaStore
```

**Structure Decision**: Se mantiene la arquitectura de 3 capas en ESM nativo definida en ADR 0001 y ADR 0002 (`src/domain/` intacto, `src/adapters/` testeable en Node sin DOM, `src/ui/` renderizado seguro). La pantalla `'escaner'` se coordina en el shell `src/ui/app.js` (análoga a `'inicio'`), integrando el escáner con `MesaStore` exclusivamente mediante `aplicarEntradaMano(resultado)` para preservar compatibilidad total con los 73 tests existentes.

## Adapter Architecture & Integration (`HandInputAdapter` / `aplicarEntradaMano`)

1. **Separación en 4 módulos cohesivos dentro de `src/adapters/`**:
   - **`camera-controller.js`**: Administra `navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })`, vincula `<video>`, extrae `CuadroCamara` (`ImageData`) vía `<canvas>` local y garantiza `detener()` idempotente llamando `track.stop()` en todos los tracks y limpiando `video.srcObject = null`.
   - **`local-ocr-engine.js`**: Implementa `OcrEnginePort` (`esLocal: true`) procesando `CuadroCamara` en memoria local mediante análisis Canvas 2D (escala de grises, umbralización adaptativa, segmentación de regiones y heurísticas de dígito/palo) para emitir `ResultadoOcrCrudo` (`LecturaCrudaCarta[]`). Inyectable/reemplazable en tests y futuras iteraciones.
   - **`scanner-normalizer.js`**: Módulo puro que valida cada `LecturaCrudaCarta` contra `src/domain/index.js` (`normalizarCarta`), descarta cualquier carta fuera de `MAZO_40` (`8`, `9`, comodines, tipos no numéricos), colapsa duplicados, evalúa confianza/ambigüedad/`> 3`/captura parcial `0–2` y produce `ResultadoNormalizacionEscaner` + `CartaInput[]` limpios.
   - **`scanner-hand-adapter.js`**: Implementa el contrato `HandInputAdapter` (`tipo: 'scanner'`, `disponible()`, `iniciar(onResultado)`, `detener()`), mantiene `EstadoSesionEscaner` explícito e inmutable en memoria y orquesta la confirmación explícita y el fallback manual.
2. **Integración vía `MesaStore.aplicarEntradaMano`**:
   - Confirmación de 3 cartas válidas → `scannerAdapter` detiene cámara y emite `{ origen: 'scanner', cartas: CartaInput[3], completa: true }` → `store.aplicarEntradaMano` invoca `confirmarMano(cartas)` → `validarMano` / `evaluarMano` de `src/domain/index.js` → navega a `'evaluacion'`.
   - Fallback manual en 1 toque → `scannerAdapter` detiene cámara inmediatamente y emite `{ origen: 'scanner-fallback', cartas: CartaInput[0..2], completa: false }` → `store.aplicarEntradaMano` precarga `0..2` cartas válidas únicas en `seleccionEnCurso` y navega a `'selector'`.

## Explicit Confirmation & Camera Release Rules

### Reglas de Confirmación Explícita (detalle completo en [contracts/scanner-adapter.md](contracts/scanner-adapter.md))

1. **Confianza baja o ausente**: Umbral conservador configurable `UMBRAL_CONFIANZA_DEFECTO = 0.85`. Toda lectura con `confianza` ausente, `NaN`, fuera de `[0, 1]` o `<= 0.85` se marca `requiereRevision: true` y bloquea el avance automático.
2. **Ambigüedad de candidatos**: Toda lectura con `>= 1` alternativa válida en `MAZO_40` o brecha `< 0.15` entre candidatos se marca `esAmbigua: true`, mostrando botones accesibles para elegir el candidato correcto o descartarlo.
3. **Más de 3 cartas en encuadre (`> 3`)**: Nunca se descartan cartas silenciosamente; todas las cartas válidas únicas detectadas se muestran desmarcadas (`seleccionada: false`) con aviso claro para que el jugador elija exactamente 3, reencuadre o pase a manual.
4. **Duplicados y cartas inválidas**: Lecturas fuera de `MAZO_40` (`8`, `9`, comodines, palos inválidos) se descartan; duplicados se colapsan marcando `'duplicado-detectado'` para revisión. Jamás se entrega una mano inválida o con repetidas.
5. **Captura parcial (`0–2` cartas válidas únicas)**: Informa explícitamente `0/3`, `1/3` o `2/3`, permitiendo reescanear o pasar en 1 toque al selector manual precargando esas `0–2` cartas válidas únicas.
6. **Alta confianza (`3/3` válidas con `confianza > 0.85`, sin ambigüedad ni duplicados)**: Presenta vista previa clara (FR-005) con confirmación directa en 1 toque o corrección/fallback manual, sin bucles bloqueantes de cámara.

### Reglas de Liberación Inmediata de Cámara

`cameraController.detener()` (ejecutando `track.stop()` en todos los tracks de `MediaStream` y limpiando `video.srcObject = null`) **DEBE ejecutarse inmediatamente y de forma síncrona** antes de emitir el resultado o cambiar de vista en todos estos eventos:
- Pulso en el control de **fallback manual en 1 toque** (`activarFallbackManual()`), desde cualquier fase.
- Confirmación exitosa de mano (`confirmarLectura()`).
- Error de hardware, revocación de permiso o evento `ended` en un track de video.
- Navegación interna (`irAVista`, `irAInicio`, `hashchange`), ocultación de pestaña (`visibilitychange` / `pagehide`) o `destruir()` en `src/ui/app.js`.

## Testing Plan (`node:test`, sin `innerHTML` inseguro)

Todas las pruebas se ejecutan con `npm test` (`node --test`) en Node.js puro sin navegador ni dependencias externas:

| Archivo de prueba | Tipo | Cobertura principal |
|---|---|---|
| `tests/unit/scanner-normalizer.test.js` | Unitaria | Validación contra `MAZO_40`; rechazo de `8`, `9`, `0`, `13`, comodines y strings numéricos; confianza ausente/`NaN`/`=== 0.85`/`< 0.85`; ambigüedad y selección de alternativa; colapso de duplicados; `> 3` cartas sin descarte silencioso; captura parcial `0–2`; sanitización de `textoCrudo` XSS. |
| `tests/unit/camera-controller.test.js` | Unitaria | Detección de disponibilidad; `getUserMedia` solo bajo demanda con `audio: false`; mapeo seguro de `NotAllowedError`/`NotFoundError`/`NotReadableError`; caída de track (`ended`) en mitad de sesión; liberación inmediata (`track.stop()` en todos los tracks) e idempotencia de `detener()`. |
| `tests/unit/local-ocr-engine.test.js` | Unitaria | Contrato `OcrEnginePort` (`esLocal === true`); análisis sobre `ImageData` sintético; degradación segura ante cuadros vacíos/inválidos; verificación estática/runtime de `0` llamadas de red (`fetch`/`XMLHttpRequest`/`WebSocket`). |
| `tests/unit/scanner-hand-adapter.test.js` | Unitaria | Máquina de estados `EstadoSesionEscaner`; flujo completo de confirmación explícita (confianza baja, ambigüedad, `> 3`, parcial `0–2`, vista previa alta confianza); verificación de que `camera.detener()` se invoca **antes** de emitir `'scanner'` o `'scanner-fallback'`. |
| `tests/contract/scanner-adapter-contract.test.js` | Contrato | Cumplimiento de `HandInputAdapter`; integración real `ScannerHandAdapter` → `MesaStore.aplicarEntradaMano`; evaluación idéntica a entrada manual (jerarquía `0–13`, envido sin Flor, "a qué mata"); precarga parcial `0–2` en fallback manual; renderizado seguro de `escaner-view.js` con DOM stub frente a payloads XSS (`<img src=x onerror=alert(1)>`). |
| `tests/unit/dom-safe.test.js` | Unitaria / Estática | Ampliar escaneo estático de prohibición de `innerHTML`, `outerHTML`, `insertAdjacentHTML` y `document.write` para cubrir `src/ui/views/escaner-view.js` y todos los nuevos archivos de `src/adapters/`. |

## Complexity Tracking

No existen violaciones a la Constitución (Principios I–VIII). No se requieren excepciones ni complejidad adicional.
