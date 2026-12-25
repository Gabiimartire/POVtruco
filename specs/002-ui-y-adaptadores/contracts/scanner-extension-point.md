# Contract: Punto de Extensión hacia `003-escaner-cartas` (Fuera de Implementación en Fase 2)

**Feature**: `002-ui-y-adaptadores`  
**Target Future Feature**: `003-escaner-cartas`  
**Status**: Solo contrato y punto de extensión — **NO implementar cámara, visión artificial ni OCR en Fase 2**.

---

## 1. Principio de Desacoplamiento

Ni `src/domain/index.js` ni la vista de evaluación (`src/ui/views/evaluacion-view.js`) conocen el origen de las 3 cartas. Todo productor de manos (hoy el selector manual; mañana el escáner por cámara/OCR) interactúa a través del mismo contrato `HandInputAdapter` y entrega sus resultados al `MesaStore`.

```text
                    ┌──────────────────────────────┐
                    │   Selector Manual (Fase 2)   │───┐
                    │   origen: 'manual'           │   │
                    └──────────────────────────────┘   │
                                                       ▼
                                           [HandInputAdapter]
                                           ResultadoEntradaMano
                                                       │
                    ┌──────────────────────────────┐   ▼
                    │ Escáner Cámara/OCR (Fase 3)  │───┴──► MesaStore.confirmarMano(cartas)
                    │ origen: 'scanner'            │              │
                    │ (fuera de alcance Fase 2)    │              ▼
                    └──────────────┬───────────────┘     src/domain/index.js
                                   │ fallback manual     validarMano / evaluarMano
                                   ▼                              │
                       precarga parcial en                        ▼
                       Selector Manual (0..2)             EvaluacionView (sin cambios)
```

---

## 2. Interfaz `HandInputAdapter`

Todo adaptador de entrada de mano (manual en Fase 2 o escáner en Fase 3) debe cumplir esta interfaz mínima:

```js
/**
 * @typedef {'manual' | 'scanner'} TipoAdaptadorEntrada
 *
 * @typedef {Readonly<{
 *   numero: number,
 *   palo: 'oro' | 'copa' | 'espada' | 'basto',
 *   confianza?: number
 * }>} CartaDetectadaInput
 *
 * @typedef {Readonly<{
 *   origen: 'manual' | 'scanner' | 'scanner-fallback',
 *   cartas: readonly CartaDetectadaInput[],
 *   completa: boolean
 * }>} ResultadoEntradaMano
 *
 * @typedef {{
 *   readonly tipo: TipoAdaptadorEntrada,
 *   readonly disponible: () => boolean,
 *   iniciar: (onResultado: (res: ResultadoEntradaMano) => void) => void,
 *   detener?: () => void
 * }} HandInputAdapter
 */
```

---

## 3. Reglas de Integración Futura para `003-escaner-cartas`

1. **Detección completa (3 cartas distintas válidas)**:
   - El adaptador de escáner emite `{ origen: 'scanner', cartas: [c1, c2, c3], completa: true }`.
   - `MesaStore.confirmarMano(res.cartas)` ejecuta `validarMano` y `evaluarMano` de `src/domain/index.js`.
   - Si el OCR devolviera por error una carta inexistente (ej. `8` de oro) o duplicada, `validarMano` rechaza la mano de forma segura sin romper el estado y activa el fallback manual.
2. **Detección parcial, baja confianza o permiso de cámara denegado**:
   - El adaptador de escáner emite `{ origen: 'scanner-fallback', cartas: [...cartasValidasUnicas], completa: false }`.
   - `MesaStore` precarga las `0..2` cartas válidas únicas en `seleccionEnCurso` y navega a `'selector'` para que el usuario complete o corrija manualmente.
3. **Respeto a Privacidad y Seguridad (Principio VI)**:
   - El futuro escáner deberá procesar video/imágenes localmente en el navegador (sin envío a servidores externos salvo especificación y consentimiento explícitos) y liberar el `MediaStream` mediante `detener()` al salir de la vista.
4. **Alcance estricto en Fase 2**:
   - En `002-ui-y-adaptadores` **no** se solicitan permisos `getUserMedia`, **no** se importan bibliotecas de cámara/OCR/ML y **no** se muestran botones rotos de escáner; únicamente se registra el contrato y se garantiza mediante prueba de contrato que `MesaStore` acepta entradas tanto de `'manual'` como de un mock de `'scanner'` / `'scanner-fallback'`.
