# Data Model: Interfaz de Mesa y Adaptadores de POVtruco (Fase 2)

**Feature**: `002-ui-y-adaptadores`  
**Date**: 2026-12-25  
**Spec**: [spec.md](spec.md)

Todas las entidades de reglas de juego (`Carta`, `Mano`, `EvaluacionMano`, `ResultadoEnvido`, `ResultadoComparacionCarta`, `EstadoAnotador`) provienen exclusivamente de `src/domain/index.js`. Este documento modela únicamente las entidades de coordinación de UI y adaptadores de la Fase 2.

---

## 1. `EstadoMesaUI` (Estado Explícito en Memoria)

Representa el estado completo de la sesión interactiva de mesa. Nunca se infiere del DOM (`innerHTML` o `dataset.*`).

| Campo | Tipo | Invariante / Regla de Validación |
|---|---|---|
| `vistaActiva` | `'selector' \| 'evaluacion' \| 'anotador'` | Por defecto `'selector'`. Navegar a `'evaluacion'` sin `manoConfirmada` es válido y renderiza un estado vacío accesible con retorno a `'selector'`. |
| `seleccionEnCurso` | `readonly Carta[]` | Longitud `0..3`, todas instancias canónicas de `MAZO_40` sin duplicados por `carta.id`. |
| `manoConfirmada` | `Mano \| null` | `null` o tupla congelada de exactamente 3 `Carta` distintas validada por `crearMano`. |
| `evaluacion` | `EvaluacionMano \| null` | Siempre `evaluarMano(manoConfirmada)` cuando `manoConfirmada !== null`; `null` en caso contrario. |
| `cartaInspeccionadaId` | `string \| null` | `null` si `manoConfirmada === null`; si hay mano, debe pertenecer a `manoConfirmada.map(c => c.id)` (por defecto la primera carta `manoConfirmada[0].id`). |
| `anotador` | `EstadoAnotador` | Estado inmutable producido exclusivamente por `crearAnotador`, `sumarPuntos`, `restarPuntos`, `deshacer` o `reiniciarAnotador`. |
| `aviso` | `{ tipo: 'info' \| 'alerta' \| 'exito', texto: string } \| null` | Texto plano sanitizado vía `sanitizarTextoSeguro` para anuncios accesibles (`aria-live`). |
| `audioSilenciado` | `boolean` | Por defecto `false`. Controla si `AudioController` emite sonidos ante cambios efectivos. |

### Transiciones de Estado

```text
[Inicio / Rehidratación]
  ├─ cargarMano() retorna Mano válida ──► manoConfirmada = Mano, seleccionEnCurso = [...Mano], evaluacion = evaluarMano(Mano), cartaInspeccionadaId = Mano[0].id
  └─ cargarMano() retorna null        ──► manoConfirmada = null, seleccionEnCurso = [], evaluacion = null, cartaInspeccionadaId = null

[Selector Manual]
  ├─ alternarCarta(numero, palo):
  │    ├─ si carta.id ya está en seleccionEnCurso ──► remover carta (longitud baja en 1)
  │    ├─ si seleccionEnCurso.length < 3          ──► agregar obtenerCarta(numero, palo)
  │    └─ si seleccionEnCurso.length === 3        ──► no-op + aviso "Ya elegiste 3 cartas"
  ├─ limpiarSeleccion():
  │    └─ seleccionEnCurso = [], manoConfirmada = null, evaluacion = null, cartaInspeccionadaId = null (limpia clave de mano en sessionStorage)
  └─ confirmarMano(cartas?):
       ├─ validarMano(cartas) válida ──► manoConfirmada = mano, evaluacion = evaluarMano(mano), cartaInspeccionadaId = mano[0].id, vistaActiva = 'evaluacion', persistir en sessionStorage
       └─ validarMano(cartas) inválida ──► mantener vistaActiva = 'selector' + aviso descriptivo

[Evaluación]
  └─ inspeccionarCarta(cartaId):
       └─ si cartaId pertenece a manoConfirmada ──► cartaInspeccionadaId = cartaId (sin recomputar reglas)

[Anotador]
  ├─ sumar(equipo, cantidad = 1):
  │    ├─ nuevo = sumarPuntos(anotador, equipo, cantidad)
  │    ├─ si nuevo === anotador (no-op en 30) ──► sin persistencia redundante, sin sonido
  │    └─ si nuevo !== anotador               ──► anotador = nuevo, persistir en sessionStorage, sonido 'sumar'
  ├─ restar(equipo, cantidad = 1):
  │    ├─ nuevo = restarPuntos(anotador, equipo, cantidad)
  │    ├─ si nuevo === anotador (no-op en 0)  ──► sin persistencia redundante, sin sonido
  │    └─ si nuevo !== anotador               ──► anotador = nuevo, persistir en sessionStorage, sonido 'restar'
  ├─ deshacerAnotador():
  │    ├─ nuevo = deshacer(anotador)
  │    ├─ si nuevo === anotador (historial vacío) ──► no-op, sin sonido
  │    └─ si nuevo !== anotador                   ──► anotador = nuevo, persistir en sessionStorage, sonido 'deshacer'
  └─ reiniciar():
       └─ anotador = reiniciarAnotador(), persistir en sessionStorage, sonido 'reiniciar'
```

---

## 2. `ModeloVistaEvaluacion` (View Model Seguro de Evaluación)

Derivado de forma pura a partir de `EvaluacionMano` y `cartaInspeccionadaId` en `src/adapters/presentation-formatter.js`.

| Campo | Tipo | Descripción |
|---|---|---|
| `cartas` | `readonly CardBadgeVM[]` | 3 elementos con `id`, `etiqueta` (ej. `"1 de Espada"`), `numero`, `palo`, `peso` (`0..13`), `etiquetaNivel` (ej. `"Nivel 13/13 — Ancho de Espada"`), `categoriaFuerza` (`'alta' \| 'media' \| 'baja'`), `esInspeccionada` (`boolean`). |
| `envido` | `{ puntos: number, descripcion: string, tieneEnvidoDePalo: boolean, cartasUsadasTexto: string }` | Sin Flor. Ejemplo: `puntos: 32`, `descripcion: "32 puntos de envido (7 de Oro + 5 de Oro + 20)"` o `"7 puntos (carta más alta, sin ligar palo)"`. |
| `aQueMata` | `{ cartaEtiqueta: string, peso: number, mata: GrupoComparacionVM, empata: GrupoComparacionVM, pierde: GrupoComparacionVM }` | Partición exacta de las 39 cartas restantes: `mata.cantidad + empata.cantidad + pierde.cantidad === 39`. Cada grupo incluye `cantidad` (`number`), `etiquetaVacia` (ej. `"No mata a ninguna carta"` para el `4`) y lista ordenada de cartas con `etiqueta` y `peso`. |

---

## 3. `ModeloVistaAnotador` (View Model Seguro del Anotador)

Derivado de forma pura a partir de `EstadoAnotador`.

| Campo | Tipo | Descripción |
|---|---|---|
| `nosotros` / `ellos` | `EquipoAnotadorVM` | `{ id, nombreVisible, puntos, zona, etiquetaZona, gano, cajasFosforos, puedeSumar, puedeRestar }` |
| `etiquetaZona` | `string` | Texto explícito independiente del color: `"Malas (0–15)"` o `"Buenas (16–30)"`. |
| `cajasFosforos` | `readonly { indice: number, cantidad: number, imagen: string, alt: string }[]` | 3 cajas visuales de 0..5 fósforos representando el tramo actual de 15 puntos (de `1..15` en malas y `16..30` en buenas), usando `app/img/fosforo0.png`..`fosforo5.png` con `alt` descriptivo (ej. `"Caja 1 de Nosotros: 5 fósforos en malas"`). |
| `ganador` | `'nosotros' \| 'ellos' \| null` | Si no es `null`, la UI muestra un banner textual de victoria (ej. `"¡Ganó Nosotros (30 puntos)!"`). |
| `puedeDeshacer` | `boolean` | Espejo directo de `anotador.puedeDeshacer`; deshabilita el botón **Deshacer** cuando el historial está vacío. |

---

## 4. `PersistenciaSesion` (Esquema en `sessionStorage`)

| Clave en `sessionStorage` | Serializador / Deserializador (`src/domain/storage.js`) | Fallback Seguro |
|---|---|---|
| `povtruco:v1:mano` | `serializarMano` / `deserializarMano` | `null` (mano vacía) |
| `povtruco:v1:anotador` | `serializarAnotador` / `deserializarAnotador` | `crearAnotador()` (`0`–`0`, `malas`, historial vacío) |

- **Regla defensiva**: Si `sessionStorage` no existe, lanza `SecurityError` (modo privado estricto), `QuotaExceededError`, o contiene JSON truncado / cartas inválidas (`8` de oro, duplicados) / puntajes fuera de `0..30` / strings con `<script>`, `cargarDesdeStorage` y `guardarEnStorage` degradan limpiamente sin lanzar excepciones hacia la UI.
- **Limpieza de mano**: Al limpiar la selección manual, se remueve la clave `povtruco:v1:mano` (si el storage expone `removeItem`, envuelto en `try/catch`).

---

## 5. `ResultadoEntradaMano` (Contrato Agnóstico de Entrada — Puente hacia `003-escaner-cartas`)

```js
/**
 * @typedef {'manual' | 'scanner' | 'scanner-fallback'} OrigenEntradaMano
 *
 * @typedef {Readonly<{
 *   origen: OrigenEntradaMano,
 *   cartas: readonly { numero: number, palo: 'oro' | 'copa' | 'espada' | 'basto' }[],
 *   completa: boolean
 * }>} ResultadoEntradaMano
 */
```

- En Fase 2 solo se implementa `origen: 'manual'`.
- Todo `ResultadoEntradaMano` pasa obligatoriamente por `validarMano` / `evaluarMano` de `src/domain/index.js` antes de entrar al estado de evaluación.
