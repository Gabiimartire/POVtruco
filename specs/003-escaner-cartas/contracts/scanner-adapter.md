# Contracts: Arquitectura de Adaptadores del Escáner de Cartas (Fase 3)

**Feature**: `003-escaner-cartas`  
**Date**: 2026-12-25  
**Depende de**:
- `src/domain/index.js` (intacto — SSOT de 40 cartas, `normalizarCarta`, `validarMano`, `sanitizarTextoSeguro`)
- `specs/002-ui-y-adaptadores/contracts/scanner-extension-point.md` (`HandInputAdapter`, `ResultadoEntradaMano`)
- `src/adapters/mesa-store.js` (`aplicarEntradaMano`)

---

## 1. Diagrama de Arquitectura de Adaptadores

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                        Capa UI Segura (src/ui/)                            │
│  app.js (shell SPA) ──► selector-view.js  (botón "Escanear cartas")       │
│                     ──► escaner-view.js   (video, confirmación, fallback)  │
│                     ──► evaluacion-view.js (sin cambios)                   │
│                     ──► anotador-view.js   (sin cambios)                   │
│  * Exclusivamente crearElemento / textContent / replaceChildren (sin XSS)  │
└────────────────────────────────────┬───────────────────────────────────────┘
                                     │ eventos explícitos de usuario
                                     ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                   Capa de Adaptadores (src/adapters/)                      │
│                                                                            │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ scanner-hand-adapter.js  (implementa HandInputAdapter)               │  │
│  │  • EstadoSesionEscaner explícito en memoria + suscripción            │  │
│  │  • Orquesta cámara, OCR local, confirmación explícita y fallback     │  │
│  │  • Emite ResultadoEntradaMano ({ origen: 'scanner'|'scanner-fallback',│  │
│  │    cartas: CartaInput[], completa })                                 │  │
│  └───┬──────────────────────────┬───────────────────────────┬───────────┘  │
│      │                          │                           │              │
│      ▼                          ▼                           ▼              │
│  camera-controller.js     scanner-normalizer.js      local-ocr-engine.js   │
│  (MediaStream lifecycle)  (SSOT 40 + reglas de       (OcrEnginePort local  │
│  • getUserMedia bajo      confirmación explícita)    en Canvas 2D, 0 red,  │
│    acción explícita       • normalizarCarta SSOT     0 deps pesadas)       │
│  • audio: false           • umbral > 0.85                                  │
│  • track.stop() inmediato • ambigüedad / >3 / 0–2                          │
│    al salir o fallback    • deduplicación / anti-XSS                       │
└────────────────────────────────────┬───────────────────────────────────────┘
                                     │ ResultadoEntradaMano (CartaInput[])
                                     ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                MesaStore.aplicarEntradaMano(resultado)                     │
│  • 'scanner' + completa:true ──► confirmarMano(cartas) ──► evaluacion      │
│  • 'scanner-fallback'        ──► precarga 0..2 válidas ──► selector        │
└────────────────────────────────────┬───────────────────────────────────────┘
                                     │
                                     ▼
┌────────────────────────────────────────────────────────────────────────────┐
│             Núcleo Puro de Dominio (src/domain/index.js) — INTACTO         │
│   MAZO_40 · normalizarCarta · validarMano · evaluarMano · sanitizarTexto   │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Contrato 1: `CameraController` (`src/adapters/camera-controller.js`)

Encapsula el acceso a cámara del navegador con inyección de dependencias para pruebas en `node:test`.

```js
/**
 * @typedef {'sin-soporte' | 'permiso-denegado' | 'sin-camara' | 'camara-ocupada' | 'error-hardware'} CodigoErrorCamara
 *
 * @typedef {Readonly<{
 *   ok: true,
 *   stream: MediaStream
 * }> | Readonly<{
 *   ok: false,
 *   codigo: CodigoErrorCamara,
 *   mensaje: string
 * }>} ResultadoInicioCamara
 *
 * @typedef {{
 *   estaDisponible: () => boolean,
 *   estaActiva: () => boolean,
 *   iniciar: (opciones?: { facingMode?: 'environment' | 'user' }) => Promise<ResultadoInicioCamara>,
 *   detener: () => void,
 *   vincularVideo: (videoEl: HTMLVideoElement | null) => void,
 *   capturarCuadro: (videoEl: HTMLVideoElement, canvasEl?: HTMLCanvasElement) => CuadroCamara | null
 * }} CameraController
 */
```

### Reglas Obligatorias de `CameraController`
1. **Nunca solicitar permiso automáticamente**: `iniciar()` solo se invoca por acción explícita del usuario.
2. **Restricciones mínimas**: Siempre solicita `{ video: { facingMode: { ideal: 'environment' } }, audio: false }` (prohibido pedir audio/micrófono).
3. **Liberación inmediata e idempotente (`detener()`)**:
   - Recorre `stream.getTracks()` y ejecuta `track.stop()` en cada track.
   - Si hay un elemento `<video>` vinculado, limpia `videoEl.srcObject = null` y llama `videoEl.pause?.()`.
   - Pone `stream = null` de modo que llamadas repetidas a `detener()` sean no-op seguras.
4. **Mapeo seguro de errores**:
   - `NotAllowedError` / `PermissionDeniedError` → `'permiso-denegado'`
   - `NotFoundError` / `DevicesNotFoundError` → `'sin-camara'`
   - `NotReadableError` / `TrackStartError` → `'camara-ocupada'`
   - Resto → `'error-hardware'`
   - Todos los mensajes devueltos son en español claro y pasan por `sanitizarTextoSeguro`.
5. **Detección de pérdida en mitad de sesión**: Escucha el evento `ended` en los tracks de video para notificar caída de hardware/revocación de permiso, ejecutar `detener()` y permitir fallback manual inmediato.

---

## 3. Contrato 2: `OcrEnginePort` (`src/adapters/local-ocr-engine.js`)

Puerto intercambiable de reconocimiento óptico local.

```js
/**
 * @typedef {{
 *   readonly nombre: string,
 *   readonly esLocal: true,
 *   disponible: () => boolean,
 *   reconocerCuadro: (
 *     cuadro: CuadroCamara,
 *     opciones?: Readonly<{ maxCandidatos?: number }>
 *   ) => Promise<ResultadoOcrCrudo>
 * }} OcrEnginePort
 */
```

### Reglas Obligatorias de `OcrEnginePort`
1. **Procesamiento 100% local (`esLocal: true`)**: Prohibido usar `fetch`, `XMLHttpRequest`, `WebSocket`, `navigator.sendBeacon` o cargar scripts/modelos desde terceros.
2. **Degradación segura**: Si el cuadro es `null`, tiene dimensiones inválidas o falla el análisis, devuelve `{ lecturas: [], advertencia: '...' }` sin lanzar excepciones no controladas.
3. **Inyectable en tests**: `crearAdaptadorEscaner({ ocrEngine: mockEngine })` permite probar deterministamente confianza baja, ambigüedad, `> 3` cartas, captura parcial `0–2`, duplicados, cartas inválidas (`8`, `9`, comodines) y payloads XSS.

---

## 4. Contrato 3: `scanner-normalizer.js` (Validación SSOT y Reglas de Confirmación Explícita)

Funciones puras sin DOM, 100% testeables en `node:test`.

```js
export const UMBRAL_CONFIANZA_DEFECTO = 0.85;
export const MARGEN_AMBIGUEDAD_DEFECTO = 0.15;

/**
 * Normaliza y valida una ResultadoOcrCrudo contra MAZO_40 (src/domain/index.js)
 * y evalúa las reglas de confirmación explícita.
 * @param {unknown} resultadoCrudo
 * @param {{ umbralConfianza?: number, margenAmbiguedad?: number }} [opciones]
 * @returns {ResultadoNormalizacionEscaner}
 */
export function normalizarLecturasEscaner(resultadoCrudo, opciones = {});

/**
 * Extrae 0..2 CartaInput válidas únicas para precarga defensiva en scanner-fallback.
 * @param {readonly CandidatoCartaValidado[]} candidatos
 * @returns {readonly Readonly<{ numero: number, palo: import('../domain/deck.js').Palo }>[]}
 */
export function extraerCartasParaFallback(candidatos);
```

### Tabla de Reglas de Confirmación Explícita (FR-002, FR-003, FR-004, FR-005)

| Condición detectada | Comportamiento obligatorio del adaptador | ¿Puede avanzar sin confirmación? |
|---|---|---|
| Carta fuera de `MAZO_40` (`8`, `9`, `0`, `13`, comodín, palo inválido, `numero` string) | Se descarta vía `normalizarCarta` (`src/domain/index.js`) y se incrementa `descartadasInvalidas`. Nunca ingresa a `candidatos`. | **No** |
| Confianza ausente (`undefined`/`null`), `NaN`, `< 0`, `> 1` | Se marca `requiereRevision: true`, motivo `'confianza-ausente'`. | **No** |
| Confianza baja o exactamente en el umbral (`confianza <= umbralConfianza`, defecto `0.85`) | Se marca `requiereRevision: true`, motivo `'confianza-baja'`. | **No** |
| Ambigüedad (`alternativasValidas.length >= 1` o brecha entre 1.º y 2.º candidato `< margenAmbiguedad`) | Se marca `esAmbigua: true`, `requiereRevision: true`, motivo `'ambiguedad-candidatos'`. La UI ofrece botones para elegir alternativa válida. | **No** |
| Cartas duplicadas en la captura (mismo `carta.id`) | Se colapsa conservando la de mayor confianza, se incrementa `duplicadosColapsados` y se añade motivo `'duplicado-detectado'`. Nunca se emite una mano con duplicados. | **No** |
| Más de 3 cartas válidas únicas en el encuadre (`candidatos.length > 3`) | `excedeTresCartas: true`, motivo `'mas-de-tres-cartas'`. Ninguna carta se descarta silenciosamente; todas inician con `seleccionada: false` hasta que el usuario marque exactamente 3 (o reescanee / pase a manual). | **No** |
| Captura parcial (`0`, `1` o `2` cartas válidas únicas) | `esCapturaParcial: true`, motivo `'captura-parcial'`. Se informa `0/3`, `1/3` o `2/3`, permitiendo reescanear o pasar en 1 toque a fallback manual precargando esas `0–2` cartas válidas únicas. | **No** |
| 3 cartas válidas únicas, todas con `confianza > umbralConfianza`, sin ambigüedad ni duplicados | `requiereConfirmacionExplicita: false`, `vistaPreviaLista: true`. Se muestra vista previa clara con botón directo "Confirmar y evaluar" y opción de corregir/fallback en 1 toque (FR-005). | Requiere acción explícita de confirmación en vista previa |

---

## 5. Contrato 4: `ScannerHandAdapter` (`src/adapters/scanner-hand-adapter.js`)

Implementa `HandInputAdapter` y se conecta a `MesaStore.aplicarEntradaMano`.

```js
/**
 * Crea el adaptador de entrada de mano por cámara/OCR cumpliendo HandInputAdapter.
 * @param {{
 *   camera?: CameraController,
 *   ocrEngine?: OcrEnginePort,
 *   umbralConfianza?: number,
 *   margenAmbiguedad?: number
 * }} [deps]
 */
export function crearAdaptadorEscaner(deps = {});
```

### API Pública de `ScannerHandAdapter`

| Método / Propiedad | Firma | Comportamiento |
|---|---|---|
| `tipo` | `'scanner'` | Propiedad de solo lectura (`HandInputAdapter`). |
| `disponible()` | `() => boolean` | Devuelve `camera.estaDisponible() && ocrEngine.disponible()`. |
| `iniciar(onResultado)` | `(cb: (res: ResultadoEntradaMano) => void) => void` | Registra el callback hacia `MesaStore.aplicarEntradaMano`. **No** abre la cámara automáticamente; establece fase `'inactivo'` (o `'no-disponible'` si `!disponible()`). |
| `detener()` | `() => void` | **Libera inmediatamente la cámara** (`camera.detener()`), limpia el callback y pasa a fase `'liberado'`. Idempotente. |
| `obtenerEstado()` | `() => EstadoSesionEscaner` | Devuelve snapshot inmutable congelado. |
| `suscribir(listener)` | `(fn: (estado) => void) => () => void` | Suscripción reactiva para `escaner-view.js`. |
| `activarCamara()` | `() => Promise<{ ok: boolean, codigo?: CodigoErrorCamara }>` | Invocado solo por clic explícito del usuario. Solicita `camera.iniciar()`, pasa a `'escaneando'` o `'error'`. |
| `procesarCuadro(cuadro)` | `(cuadro: CuadroCamara) => Promise<EstadoSesionEscaner>` | Invoca `ocrEngine.reconocerCuadro(cuadro)`, aplica `normalizarLecturasEscaner` y transiciona a `'requiere-confirmacion'` con estado detallado. |
| `seleccionarAlternativa(indiceCandidato, cartaInput)` | `(idx: number, carta: CartaInput) => boolean` | Reemplaza un candidato ambiguo/dudoso por una alternativa válida de `MAZO_40`, evitando introducir duplicados con el resto de la mano. |
| `alternarSeleccionCandidato(cartaId)` | `(cartaId: string) => boolean` | En modo `> 3` cartas, permite marcar/desmarcar exactamente 3 cartas candidatas. |
| `descartarCandidato(cartaId)` | `(cartaId: string) => boolean` | Remueve un candidato dudoso; si quedan `< 3`, actualiza el estado a captura parcial (`0–2`). |
| `reescanear()` | `() => void` | Limpia candidatos actuales y vuelve a fase `'escaneando'` (o reactiva cámara si estaba pausada). |
| `confirmarLectura()` | `() => Readonly<{ ok: true, resultado } \| { ok: false, error: string }>` | Valida las 3 cartas elegidas con `validarMano` de `src/domain/index.js`. Si es válida: **1) ejecuta `camera.detener()` inmediatamente**, **2) emite `{ origen: 'scanner', cartas: CartaInput[], completa: true }`**. Si no es válida, no emite nada y mantiene la pantalla de confirmación. |
| `activarFallbackManual()` | `() => Readonly<{ ok: true, resultado }>` | Invocable desde **cualquier** fase. **1) Ejecuta `camera.detener()` inmediatamente**, **2) extrae `0..2` `CartaInput` válidas únicas**, **3) emite `{ origen: 'scanner-fallback', cartas, completa: false }`** hacia `MesaStore.aplicarEntradaMano`. |

---

## 6. Contrato 5: Integración Segura en UI (`src/ui/views/escaner-view.js` y `src/ui/app.js`)

1. **Punto de entrada desde Selector (`src/ui/views/selector-view.js`)**:
   - Añadir botón semántico accesible `"Escanear con cámara"` (`type="button"`) en el encabezado/barra de acciones del selector manual (cuando el adaptador esté montado).
2. **Navegación y liberación garantizada en `src/ui/app.js`**:
   - Añadir pantalla `'escaner'` en el shell (`#escaner`), preservando intacto `VISTAS_MESA` en `MesaStore`.
   - Toda salida de `'escaner'` (`irAVista`, `irAInicio`, `hashchange`, `pagehide`, `visibilitychange` con `document.hidden === true`, `destruir()`) invoca `scannerAdapter.detener()` garantizando liberación inmediata de la cámara.
   - Al conectar `scannerAdapter.iniciar((res) => { mostrarEscaner = false; store.aplicarEntradaMano(res); })`, tanto `'scanner'` (hacia `'evaluacion'`) como `'scanner-fallback'` (hacia `'selector'` con precarga `0–2`) fluyen por el contrato ya probado en Fase 2.
3. **Renderizado anti-XSS y accesibilidad (`src/ui/views/escaner-view.js`)**:
   - Prohibido `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` y atributos `on*`.
   - Construir todo el DOM con `crearElemento` y `reemplazarContenido` (`src/ui/dom.js`) y sanitizar textos externos con `sanitizarTextoSeguro`.
   - Botón persistente de **fallback manual en 1 toque** (`id="btn-fallback-manual"`, texto `"Elegir manualmente"`) visible en todos los estados del escáner.
   - Indicadores textuales independientes del color para cada carta (`"Confianza alta"`, `"Confianza baja — revisar"`, `"Lectura ambigua — elegí opción"`, `"Captura parcial: X/3"`).
