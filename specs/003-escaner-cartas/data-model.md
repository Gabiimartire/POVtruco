# Data Model: Escáner de Cartas por Cámara/OCR como Adaptador de Entrada (Fase 3)

**Feature**: `003-escaner-cartas`  
**Date**: 2026-12-25  
**Spec**: [specs/003-escaner-cartas/spec.md](spec.md)  
**Regla SSOT**: Toda carta canónica, número (`1`–`7`, `10`–`12`), palo (`oro`, `copa`, `espada`, `basto`) y validación de mano proviene exclusivamente de `src/domain/index.js` sin duplicar reglas ni modificar `src/domain/`.

---

## 1. Entidades de Entrada Cruda del Motor OCR (`OcrEnginePort`)

### 1.1 `CuadroCamara`

Representa un frame capturado localmente en memoria del navegador para análisis por `OcrEnginePort`. Nunca se serializa hacia red ni almacenamiento persistente.

| Campo | Tipo | Obligatorio | Reglas de validación |
|---|---|---|---|
| `width` | `number` | Sí | Entero positivo (`> 0`). |
| `height` | `number` | Sí | Entero positivo (`> 0`). |
| `data` | `Uint8ClampedArray` | Sí | Longitud exacta `width * height * 4` (RGBA) compatible con `ImageData`. |
| `capturadoEn` | `number` | No | Timestamp local (`Date.now()`), solo para métricas locales de sesión. |

### 1.2 `AlternativaCruda`

Par candidato sin validar emitido por el motor OCR cuando una región tiene más de una interpretación plausible.

| Campo | Tipo | Obligatorio | Reglas de validación |
|---|---|---|---|
| `numero` | `unknown` | Sí | Se valida estrictamente contra `esNumeroValido` (entero `1..7` o `10..12`; strings o `8`/`9` se rechazan). |
| `palo` | `unknown` | Sí | Se valida estrictamente contra `esPaloValido` (`'oro' \| 'copa' \| 'espada' \| 'basto'`). |
| `confianza` | `number \| undefined` | No | Si está presente debe ser finito en `[0, 1]`; si falta o es inválido se trata como `null` (baja confianza). |

### 1.3 `LecturaCrudaCarta`

Resultado sin validar emitido por `OcrEnginePort` para una posible carta detectada en un cuadro.

| Campo | Tipo | Obligatorio | Reglas de validación |
|---|---|---|---|
| `numero` | `unknown` | Sí | Validado vía `normalizarCarta` de `src/domain/index.js`. Si es `8`, `9`, `0`, `13`, `string` o comodín, la lectura se descarta como inválida. |
| `palo` | `unknown` | Sí | Validado vía `normalizarCarta`. Si no es uno de los 4 palos oficiales, la lectura se descarta. |
| `confianza` | `number \| null \| undefined` | No | Escala `0..1`. Si falta, es `NaN`, `< 0` o `> 1`, se normaliza a `null` y fuerza confirmación explícita. |
| `alternativas` | `readonly AlternativaCruda[]` | No | Cada alternativa se filtra contra `MAZO_40`, excluyendo duplicados del candidato principal y entre sí. |
| `textoCrudo` | `string` | No | Texto diagnóstico opcional del motor OCR. **Siempre** se sanitiza con `sanitizarTextoSeguro` antes de cualquier visualización. |

### 1.4 `ResultadoOcrCrudo`

Salida completa del análisis de un cuadro por `OcrEnginePort`.

| Campo | Tipo | Obligatorio | Reglas de validación |
|---|---|---|---|
| `lecturas` | `readonly LecturaCrudaCarta[]` | Sí | Arreglo de `0..N` lecturas crudas; si no es arreglo se trata como `[]`. |
| `advertencia` | `string \| null` | No | Mensaje opcional (ej. poca luz); siempre sanitizado con `sanitizarTextoSeguro`. |

---

## 2. Entidades Validadas del Adaptador (`src/adapters/scanner-normalizer.js`)

### 2.1 `MotivoRevision`

Enumeración explícita de causas que bloquean el avance automático y exigen confirmación explícita del usuario:

```js
/**
 * @typedef {
 *   | 'confianza-baja'
 *   | 'confianza-ausente'
 *   | 'ambiguedad-candidatos'
 *   | 'mas-de-tres-cartas'
 *   | 'duplicado-detectado'
 *   | 'captura-parcial'
 *   | 'lecturas-invalidas-descartadas'
 * } MotivoRevision
 */
```

### 2.2 `CandidatoCartaValidado`

Representación inmutable (`Object.freeze`) validada contra `MAZO_40` que alimenta la UI de confirmación explícita sin contaminar `src/domain/`.

| Campo | Tipo | Reglas / Invariantes |
|---|---|---|
| `carta` | `Carta` | Instancia canónica congelada de `MAZO_40` (`src/domain/index.js`). |
| `cartaInput` | `CartaInput` | Objeto `{ numero: number, palo: Palo }` congelado con tipos numéricos estrictos. |
| `confianza` | `number \| null` | Número finito en `[0, 1]` o `null` si el motor no reportó puntaje válido. |
| `requiereRevision` | `boolean` | `true` si `confianza === null`, `confianza <= umbralConfianza`, `esAmbigua === true` o tuvo colisión de duplicado. |
| `esAmbigua` | `boolean` | `true` si tiene `>= 1` alternativa válida en `alternativasValidas` o diferencia `< margenAmbiguedad`. |
| `alternativasValidas` | `readonly Readonly<{ carta: Carta, cartaInput: CartaInput, confianza: number \| null }>[]` | Solo cartas válidas de `MAZO_40`, distintas de `carta.id` y sin duplicados entre sí. |
| `motivos` | `readonly MotivoRevision[]` | Lista inmutable de motivos específicos de esta carta (p. ej. `['confianza-baja', 'ambiguedad-candidatos']`). |
| `seleccionada` | `boolean` | En modo `> 3` cartas, indica si el jugador incluyó esta carta en su mano de 3; por defecto `false` cuando hay `> 3` candidatas para evitar selección silenciosa arbitraria. |

### 2.3 `ResultadoNormalizacionEscaner`

Resultado inmutable de procesar un `ResultadoOcrCrudo` contra `MAZO_40` y las políticas de confirmación.

| Campo | Tipo | Reglas / Invariantes |
|---|---|---|
| `candidatos` | `readonly CandidatoCartaValidado[]` | Cartas válidas únicas normalizadas (de `0` a `N`). |
| `descartadasInvalidas` | `number` | Contador entero `>= 0` de lecturas rechazadas por estar fuera de `MAZO_40` (`8`, `9`, comodines, tipos inválidos). |
| `duplicadosColapsados` | `number` | Contador entero `>= 0` de lecturas repetidas del mismo `carta.id` en el mismo cuadro. |
| `excedeTresCartas` | `boolean` | `true` cuando `candidatos.length > 3`. |
| `esCapturaParcial` | `boolean` | `true` cuando `candidatos.length < 3` (`0`, `1` o `2`). |
| `requiereConfirmacionExplicita` | `boolean` | `true` si `esCapturaParcial \|\| excedeTresCartas \|\| duplicadosColapsados > 0 \|\| candidatos.some(c => c.requiereRevision)`. |
| `motivosGlobales` | `readonly MotivoRevision[]` | Unión ordenada y sin duplicados de todos los motivos activos en la captura. |
| `vistaPreviaLista` | `boolean` | `true` solo cuando `candidatos.length === 3 && !requiereConfirmacionExplicita` (alta confianza, pero igual pasa por vista previa/confirmación FR-005). |

---

## 3. Máquina de Estados: `EstadoSesionEscaner`

Modelado explícito en memoria dentro de `ScannerHandAdapter` (`Object.freeze`), jamás inferido desde el DOM ni `dataset.*` (Principio III).

### 3.1 Fases (`FaseEscaner`)

```text
  inactivo ──(usuario pulsa "Activar cámara")──► solicitando-permiso
      │                                                 │
      │ (cámara no soportada)                           ├──(permiso OK)──► escaneando
      ▼                                                 │                      │
  no-disponible                                         │ (permiso denegado /  ├──(captura procesada)──► requiere-confirmacion
      │                                                 │  error hardware)     │                             │
      │                                                 ▼                      │                             ├──(reescanear)──► escaneando
      │                                               error                    │                             ├──(confirmar 3 válidas)──► liberado (emite 'scanner')
      │                                                 │                      │                             └──(fallback 1 toque)────► liberado (emite 'scanner-fallback')
      └───────────(fallback 1 toque / salir)────────────┴──────────────────────┴──────────────────────────────────────────────► liberado
```

| Fase | Cámara activa | Acciones válidas |
|---|---|---|
| `'inactivo'` | No | `iniciarCamara()`, `activarFallbackManual()` |
| `'solicitando-permiso'` | Pendiente | Esperar resolución de `getUserMedia`, `activarFallbackManual()`, `detener()` |
| `'escaneando'` | Sí (`MediaStream`) | `capturarCuadro()`, `activarFallbackManual()`, `detener()` |
| `'requiere-confirmacion'` | Sí o pausada en vista previa (liberada al confirmar o pasar a fallback) | `seleccionarAlternativa()`, `alternarInclusionCandidato()` (si `>3`), `descartarCandidato()`, `confirmarLectura()`, `reescanear()`, `activarFallbackManual()`, `detener()` |
| `'no-disponible'` | No | `activarFallbackManual()`, `detener()` |
| `'error'` | No (liberada) | `reintentarCamara()`, `activarFallbackManual()`, `detener()` |
| `'liberado'` | No (tracks detenidos) | Estado terminal seguro tras salir, confirmar o pasar a fallback; puede reiniciarse con nueva sesión `iniciar()`. |

### 3.2 Estructura de `EstadoSesionEscaner`

| Campo | Tipo | Descripción |
|---|---|---|
| `fase` | `FaseEscaner` | Fase actual de la máquina de estados. |
| `camaraDisponible` | `boolean` | Si `mediaDevices.getUserMedia` está disponible en el entorno. |
| `camaraActiva` | `boolean` | `true` únicamente mientras exista un `MediaStream` con tracks activos. |
| `candidatos` | `readonly CandidatoCartaValidado[]` | Cartas válidas únicas detectadas en la última captura (`0..N`). |
| `cartasValidasParaFallback` | `readonly CartaInput[]` | Subconjunto inmutable de `0..2` cartas válidas únicas listas para precarga defensiva en `scanner-fallback`. |
| `motivosRevision` | `readonly MotivoRevision[]` | Motivos activos de confirmación explícita. |
| `descartadasInvalidas` | `number` | Cantidad de lecturas fuera de `MAZO_40` filtradas en el último cuadro. |
| `umbralConfianza` | `number` | Umbral configurado (defecto `0.85`). |
| `mensajeEstado` | `string` | Texto en español ya sanitizado con `sanitizarTextoSeguro` (nunca HTML). |
| `codigoError` | `CodigoErrorCamara \| null` | Código tipado de error de cámara (`'sin-soporte' \| 'permiso-denegado' \| 'sin-camara' \| 'camara-ocupada' \| 'error-hardware' \| 'error-ocr'`). |

---

## 4. Contrato de Salida hacia `MesaStore.aplicarEntradaMano`

### 4.1 Confirmación exitosa de mano (`origen: 'scanner'`)

```js
/**
 * @typedef {Readonly<{
 *   origen: 'scanner',
 *   cartas: readonly [
 *     Readonly<{ numero: number, palo: Palo }>,
 *     Readonly<{ numero: number, palo: Palo }>,
 *     Readonly<{ numero: number, palo: Palo }>
 *   ],
 *   completa: true
 * }>} ResultadoEscanerConfirmado
 */
```

- **Precondición**: `validarMano(cartas).valida === true` (exactamente 3 cartas válidas únicas de `MAZO_40` con `numero` entero estricto) **y** confirmación explícita del usuario.
- **Postcondición**: `cameraController.detener()` ya fue ejecutado (`camaraActiva === false`) **antes** de emitir el resultado a `MesaStore.aplicarEntradaMano`.

### 4.2 Fallback manual en un toque (`origen: 'scanner-fallback'`)

```js
/**
 * @typedef {Readonly<{
 *   origen: 'scanner-fallback',
 *   cartas: readonly Readonly<{ numero: number, palo: Palo }>[], // longitud 0, 1 o 2
 *   completa: false
 * }>} ResultadoEscanerFallback
 */
```

- **Precondición**: Invocable desde **cualquier** fase (`inactivo`, `solicitando-permiso`, `escaneando`, `requiere-confirmacion`, `no-disponible`, `error`).
- **Postcondición**:
  1. `cameraController.detener()` se ejecuta de inmediato (`track.stop()` en todos los tracks).
  2. `cartas` contiene entre `0` y `2` `CartaInput` válidas únicas ya reconocidas (si había 3 o más en revisión no confirmada, se transfieren como máximo las 2 primeras seleccionadas o válidas únicas para que el jugador complete/corrija en el selector manual conforme al contrato `aplicarEntradaMano` de `MesaStore`).
  3. `MesaStore.aplicarEntradaMano` precarga esas `0..2` cartas en `seleccionEnCurso` y navega a `'selector'`.
