# Quickstart Validation Guide: Escáner de Cartas por Cámara/OCR (Fase 3)

**Feature**: `003-escaner-cartas`  
**Date**: 2026-12-25  
**Referencias**:
- Especificación: [spec.md](spec.md)
- Modelo de datos: [data-model.md](data-model.md)
- Contratos de adaptadores: [contracts/scanner-adapter.md](contracts/scanner-adapter.md)
- ADR de estrategia OCR local: [docs/decisions/0003-motor-ocr-local-y-fallback.md](../../docs/decisions/0003-motor-ocr-local-y-fallback.md)

---

## 1. Prerrequisitos

- **Node.js `>= 20.0.0`** (verificado con `v24.19.0`; `0` dependencias externas, no requiere `npm install` ni build).
- Navegador moderno (Chrome/Firefox/Safari) para validación visual móvil/escritorio vía servidor HTTP local (`scripts/dev-server.mjs`).

---

## 2. Validación Automatizada con `node:test`

Ejecutar toda la suite unitaria y de contrato (incluyendo las 73 pruebas previas de Fase 1/2 más las nuevas pruebas de Fase 3):

```bash
npm test
```

### Escenarios que DEBEN pasar en verde

1. **Normalización SSOT y reglas de confirmación explícita (`tests/unit/scanner-normalizer.test.js`)**:
   - Cartas válidas de `MAZO_40` normalizadas a `CartaInput` con `numero` entero estricto.
   - Rechazo de `8`, `9`, `0`, `13`, comodines, palos inválidos y strings numéricos (`"7"`).
   - Confianza ausente, `NaN` o exactamente en el umbral (`<= 0.85`) marcada como `requiereRevision: true`.
   - Ambigüedad de candidatos, duplicados colapsados, `> 3` cartas sin descarte silencioso y captura parcial (`0/3`, `1/3`, `2/3`).
2. **Ciclo de vida de cámara (`tests/unit/camera-controller.test.js`)**:
   - Solicitud bajo demanda con `audio: false` y `facingMode: { ideal: 'environment' }`.
   - Liberación inmediata (`track.stop()` en todos los tracks y `video.srcObject = null`) e idempotencia de `detener()`.
   - Manejo controlado de `NotAllowedError`, `NotFoundError`, `NotReadableError` y pérdida de track en mitad de sesión.
3. **Motor OCR local (`tests/unit/local-ocr-engine.test.js`)**:
   - `esLocal === true`, degradación segura ante cuadros vacíos o inválidos y `0` llamadas de red.
4. **Adaptador de escáner (`tests/unit/scanner-hand-adapter.test.js`)**:
   - Transiciones de `EstadoSesionEscaner`, corrección de candidatos ambiguos, selección de 3 entre `> 3`, confirmación explícita y liberación inmediata de cámara al pasar al fallback manual en 1 toque.
5. **Contrato `HandInputAdapter` ↔ `MesaStore.aplicarEntradaMano` y seguridad anti-XSS (`tests/contract/scanner-adapter-contract.test.js` y `tests/unit/dom-safe.test.js`)**:
   - Evaluación bit-a-bit idéntica entre entrada por escáner y entrada manual (jerarquía `0–13`, envido sin Flor, "a qué mata").
   - Fallback manual precargando `0–2` cartas válidas únicas y navegando a `'selector'`.
   - Neutralización de payloads XSS (`<img src=x onerror=alert(1)>`) en textos OCR y mensajes de error; `0` usos de `innerHTML`, `outerHTML`, `insertAdjacentHTML` o `document.write` en `src/ui/` y `src/adapters/`.

---

## 3. Verificación de Integridad del Repositorio

Comprobar que ni la auditoría baseline ni el núcleo de dominio fueron modificados:

```bash
git diff --name-only docs/baseline/ src/domain/
```

**Resultado esperado**: salida completamente vacía (0 archivos modificados en `docs/baseline/` y `src/domain/`).

---

## 4. Verificación Visual Real (Móvil y Escritorio)

1. Iniciar el servidor estático local:
   ```bash
   npm run dev
   ```
2. Abrir la aplicación en navegador real en resolución móvil (`390×844` vertical y horizontal) y escritorio (`1280×800`):
   - Verificar que el zoom del navegador sigue habilitado (sin `user-scalable=no`).
   - Pulsar **"Escanear con cámara"** desde el selector manual y comprobar que la cámara **no** se solicita antes de la acción explícita del usuario.
   - Simular permiso denegado o entorno sin cámara: comprobar mensaje claro en español y retorno en **1 toque** al selector manual.
   - Con cámara activa o en confirmación parcial (`1/3` o `2/3`), pulsar **"Elegir manualmente"**: comprobar que el indicador de cámara se apaga de inmediato (`< 1 s`) y las cartas válidas ya detectadas aparecen precargadas en el selector manual.
   - Confirmar una mano de 3 cartas válidas y comprobar que la vista de evaluación muestra jerarquía, envido y "a qué mata" de forma idéntica al flujo manual.
   - Confirmar en DevTools → Network que **0** frames, imágenes o telemetría salen del dispositivo.
