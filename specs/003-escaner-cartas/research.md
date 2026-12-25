# Phase 0 Research: Escáner de Cartas por Cámara/OCR como Adaptador de Entrada (Fase 3)

**Feature**: `003-escaner-cartas`  
**Date**: 2026-12-25  
**Spec**: [specs/003-escaner-cartas/spec.md](spec.md)  
**ADR asociado**: [docs/decisions/0003-motor-ocr-local-y-fallback.md](../../docs/decisions/0003-motor-ocr-local-y-fallback.md)

---

## 1. Estrategia de Motor OCR Local sin Dependencias Pesadas

- **Decision**: Adoptar una arquitectura basada en el puerto inyectable `OcrEnginePort` (`reconocerCuadro(cuadro, opciones)`) con una implementación local liviana por defecto en ESM nativo (`src/adapters/local-ocr-engine.js`) sobre `CanvasRenderingContext2D` / `ImageData`, sin dependencias externas en `package.json` ni comunicación con servidores de terceros.
- **Rationale**:
  - Preserva `0` dependencias y `0` paso de build (ADR 0001 y ADR 0002; Principio II).
  - Garantiza ejecución 100% local en memoria del dispositivo sin envío de frames ni telemetría (Principio VI, FR-008).
  - Permite inyectar motores simulados deterministas en `node:test` para cubrir el 100% de las reglas de validación, confirmación y fallback (Principio V, FR-013).
  - Mantiene la puerta abierta para un proveedor OCR/WASM local con carga diferida en el futuro mediante un nuevo ADR sin cambiar `ScannerHandAdapter`, `MesaStore` ni `src/domain/`.
- **Alternatives considered**:
  - APIs Cloud Vision/OCR: descartadas por violar privacidad local (Principio VI) y requerir backend/conectividad.
  - `tesseract.js` / `opencv.js` como dependencia directa: descartadas por peso inicial de 8–20 MB en móvil, necesidad de alojamiento/SRI de WASM y falta de reconocimiento nativo de palos gráficos españoles.

---

## 2. Integración con `HandInputAdapter` y `MesaStore.aplicarEntradaMano`

- **Decision**: Implementar `crearAdaptadorEscaner(deps)` en `src/adapters/scanner-hand-adapter.js` cumpliendo la interfaz `HandInputAdapter` definida en Fase 2 (`specs/002-ui-y-adaptadores/contracts/scanner-extension-point.md`) e integrarlo en `src/ui/app.js` invocando exclusivamente `store.aplicarEntradaMano(resultado)` para entregar manos confirmadas (`origen: 'scanner'`, `completa: true`) o disparar el fallback manual (`origen: 'scanner-fallback'`, `completa: false`, `cartas: 0..2`).
- **Rationale**:
  - `MesaStore.aplicarEntradaMano` ya existe en `src/adapters/mesa-store.js` (líneas 217–258) y maneja exactamente ambos contratos:
    - Cuando `origen === 'scanner'` y `completa === true`, delega en `confirmarMano(resultado.cartas)` → `validarMano` / `evaluarMano` de `src/domain/index.js`, asegurando evaluación idéntica al selector manual y rechazo seguro de cualquier carta inválida o duplicada.
    - Cuando `origen === 'scanner-fallback'` o `completa === false`, normaliza defensivamente hasta `2` cartas válidas únicas en `seleccionEnCurso`, navega a `'selector'` y muestra un aviso informativo.
  - No se requiere tocar `src/domain/` ni `evaluacion-view.js`.
  - Para la vista del escáner en el shell SPA, `src/ui/app.js` gestionará la vista `'escaner'` (o submodo controlado de entrada) llamando `scannerAdapter.detener()` en **toda** transición fuera del escáner (`irAVista`, `irAInicio`, `hashchange`, `pagehide`/`visibilitychange`, `destruir`).
- **Alternatives considered**:
  - Añadir un cuarto estado permanente en `VISTAS_MESA` dentro de `MesaStore` vs. mantener `VISTAS_MESA` compatible o extenderlo de forma aditiva:
    - Si se extiende `VISTAS_MESA` en `MesaStore`, se debe verificar que no rompa tests existentes de `mesa-store.test.js`. Alternativamente, gestionar `'escaner'` como estado de pantalla del shell en `src/ui/app.js` (igual que `mostrarPortada` para `'inicio'`) evita cualquier cambio de contrato en `VISTAS_MESA` de `MesaStore` y mantiene 100% compatibilidad retroactiva con los 73 tests existentes. **Se elige gestionar la pantalla `'escaner'` en `src/ui/app.js` (análoga a `'inicio'`)** junto con el estado explícito en memoria `EstadoSesionEscaner` dentro de `ScannerHandAdapter`, manteniendo intacta la semántica de `VISTAS_MESA` (`'selector' | 'evaluacion' | 'anotador'`) y usando `store.aplicarEntradaMano(...)` como único punto de entrega de manos.

---

## 3. Reglas de Confirmación Explícita y Umbral de Confianza

- **Decision**: Establecer un umbral de confianza conservador y configurable **`UMBRAL_CONFIANZA_DEFECTO = 0.85`** (escala `0..1`, estrictamente `confianza > umbral` o `>= umbral`? Según Edge Case del spec: *"Si una lectura no provee métrica de confianza o queda en el límite inferior del umbral definido, el adaptador DEBE tratarla conservadoramente como de baja confianza y exigir confirmación explícita"* → por lo tanto, **alta confianza exige `typeof confianza === 'number' && Number.isFinite(confianza) && confianza > umbral`**).
- **Rationale**:
  - Cumple textualmente el Edge Case de `spec.md`: confianza ausente, `NaN`, fuera de rango (`< 0` o `> 1`) o exactamente igual al umbral (`=== 0.85`) se clasifica como **baja confianza** y bloquea el avance automático.
  - Reglas que exigen confirmación explícita (bloquean avance automático y pasan a fase `'requiere-confirmacion'`):
    1. **Confianza baja**: Al menos una carta válida tiene `confianza` ausente, no finita o `<= umbralConfianza` (por defecto `0.85`).
    2. **Ambigüedad**: Al menos una lectura presenta `candidatosAlternativos` válidos adicionales (`>= 1` alternativa distinta dentro de `MAZO_40`) o una brecha de confianza insuficiente respecto al segundo candidato (`margenAmbiguedad`, defecto `0.15`).
    3. **Más de 3 cartas en encuadre (`> 3`)**: El motor detecta 4 o más cartas válidas únicas en el mismo cuadro. Nunca se descartan silenciosamente; se muestran todas las candidatas válidas detectadas para que el jugador marque exactamente 3 (o reencuadre / pase a manual).
    4. **Duplicados detectados**: El motor reporta dos o más lecturas de la misma carta (`id` repetido). Se deduplican conservando la mejor lectura y marcando `motivo: 'duplicado-detectado'` para revisión explícita.
    5. **Captura parcial (`0–2` cartas válidas únicas)**: Menos de 3 cartas válidas únicas tras filtrar cartas fuera de `MAZO_40` (`8`, `9`, comodines, palos inválidos). Se informa `0/3`, `1/3` o `2/3` y se ofrece reescanear o pasar en 1 toque a fallback manual conservando las cartas válidas únicas (`0–2`).
    6. **Vista previa incluso en alta confianza (FR-005)**: Aun cuando las 3 cartas válidas únicas superen el umbral sin ambigüedad ni duplicados, se muestra una vista previa clara de las 3 cartas reconocidas con acción directa de confirmar o corregir/pasar a manual en un toque antes de cerrar el escáner.
- **Alternatives considered**:
  - Avance automático silencioso sin vista previa al superar `0.85`: descartado porque FR-005 exige vista previa clara y opción de corregir en un toque sin quedar atrapado en un bucle de cámara.

---

## 4. Ciclo de Vida de Cámara y Liberación Inmediata (`MediaStream`)

- **Decision**: Encapsular todo acceso a `navigator.mediaDevices.getUserMedia` en `src/adapters/camera-controller.js` (`crearControladorCamara(deps)`) con inyección de `mediaDevices` para tests en `node:test`.
- **Rationale**:
  - **Permiso explícito (FR-007)**: `iniciar()` solo se invoca tras clic/toque explícito del usuario en "Escanear cartas" o "Activar cámara"; jamás en carga de página.
  - **Preferencia de cámara trasera en móvil**: Solicita `{ video: { facingMode: { ideal: 'environment' } }, audio: false }` (nunca solicita micrófono).
  - **Liberación inmediata y garantizada**: `detener()` invoca `track.stop()` en **todos** los tracks de `stream.getTracks()`, limpia `video.srcObject = null` (si existe), cancela temporizadores/bucles de captura y marca el estado como `'liberado'`. Es idempotente (seguro llamarlo múltiples veces).
  - **Disparadores obligatorios de liberación inmediata**:
    1. Pulso en el botón de **fallback manual en 1 toque** (libera cámara **antes** de emitir `scanner-fallback` y navegar al selector).
    2. Confirmación exitosa de mano (libera cámara antes de emitir `scanner` y navegar a evaluación).
    3. Error de hardware, revocación de permiso (`NotAllowedError`, `NotFoundError`, `NotReadableError`, `OverconstrainedError`) o evento `ended` en un `MediaStreamTrack`.
    4. Navegación interna (`irAVista`, `irAInicio`, `hashchange`), cambio de visibilidad (`visibilitychange` oculto), `pagehide` o `destruir()` de `mountMesaApp`.
- **Alternatives considered**:
  - Mantener el stream activo en pausa (`track.enabled = false`) al pasar al selector manual: **rechazado** porque mantiene el indicador de cámara encendido en el teléfono y viola FR-007 y SC-003.

---

## 5. Seguridad Anti-XSS y Accesibilidad Mobile-First

- **Decision**: Renderizar toda la vista del escáner (`src/ui/views/escaner-view.js`) exclusivamente mediante `crearElemento` y `reemplazarContenido` de `src/ui/dom.js`, sanitizando cualquier cadena externa (texto OCR crudo, nombres de error de `DOMException`, etiquetas de estado) con `sanitizarTextoSeguro` de `src/domain/index.js`.
- **Rationale**:
  - Elimina todo vector de XSS por `innerHTML`, `outerHTML`, `insertAdjacentHTML` o `document.write` (Principio VI, FR-009).
  - Permite extender la prueba estática de `tests/unit/dom-safe.test.js` para auditar también `src/ui/views/escaner-view.js` y todos los nuevos adaptadores en `src/adapters/`.
  - Accesibilidad (Principio IV, FR-011):
    - Controles semánticos `<button type="button">`, `aria-live="polite"` para anuncios de estado (`0/3`, `1/3`, `2/3`, `3/3`, confianza baja, error de cámara).
    - Indicadores textuales y simbólicos independientes del color (ej. `[Confianza baja]`, `[Ambigua]`, `[Requiere revisión]`, `[Lista]`).
    - Botón persistente de **fallback manual en un toque** ("Elegir manualmente") visible sin scroll en móvil y escritorio en todos los estados.
    - Zoom del navegador habilitado (sin tocar el `<meta name="viewport">` seguro de `app/index.html`).

---

## 6. Estrategia de Pruebas Unitarias y de Contrato en `node:test`

- **Decision**: Diseñar una suite completa en `node:test` + `node:assert/strict` (sin dependencias externas) dividida en pruebas unitarias (`tests/unit/`) y pruebas de contrato (`tests/contract/`), manteniendo intactos los 73 tests existentes.
- **Rationale**:
  - Cobertura determinista sin cámara física ni navegador:
    - `tests/unit/scanner-normalizer.test.js`: normalización de `LecturaCrudaCarta` contra `MAZO_40`, rechazo de `8`, `9`, `0`, `13`, comodines, strings numéricos, palos inexistentes, deduplicación, manejo de `> 3` cartas, confianza ausente/en el umbral (`0.85`), ambigüedad y payloads XSS.
    - `tests/unit/camera-controller.test.js`: disponibilidad de `mediaDevices`, solicitud bajo demanda con `audio: false`, mapeo seguro de errores (`NotAllowedError`, `NotFoundError`, `NotReadableError`, fallo en mitad de sesión), liberación inmediata (`track.stop()` en todos los tracks) e idempotencia de `detener()`.
    - `tests/unit/local-ocr-engine.test.js`: contrato de `OcrEnginePort` sobre `ImageData` sintético, degradación segura ante cuadros vacíos/oscuros/inválidos, cero llamadas de red.
    - `tests/unit/scanner-hand-adapter.test.js`: máquina de estados `EstadoSesionEscaner`, reglas de confirmación explícita (baja confianza, ambigüedad, `> 3` cartas, captura parcial `0–2`, corrección de candidato, vista previa alta confianza), liberación inmediata de cámara al activar fallback manual en 1 toque.
    - `tests/contract/scanner-adapter-contract.test.js`: contrato completo `ScannerHandAdapter` ↔ `HandInputAdapter` ↔ `MesaStore.aplicarEntradaMano`, equivalencia bit-a-bit de evaluación frente al selector manual, precarga parcial `0–2` en fallback, renderizado seguro sin `innerHTML` en `escaner-view.js` con payloads XSS, e invariante de no modificación de `src/domain/`.
- **Alternatives considered**:
  - Añadir Playwright/Puppeteer como dependencia de `npm test`: descartado por YAGNI (Principio II y V); la verificación visual en navegador real móvil/escritorio se documenta en `quickstart.md` como compuerta manual, igual que en Fase 2.
