# Quickstart & Validation Guide: Interfaz de Mesa y Adaptadores (Fase 2)

**Feature**: `002-ui-y-adaptadores`  
**Date**: 2026-12-25  
**Spec**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

Esta guía define los pasos verificables para validar de extremo a extremo la Fase 2 (pruebas automatizadas de dominio + adaptadores y verificación visual real en navegador en móvil y escritorio), sin dependencias externas.

---

## 1. Prerrequisitos

- Node.js `>= 20.0.0` (entorno verificado: `v24.19.0`).
- Cero paquetes externos requeridos (`npm test` corre directamente con `node:test`).
- Navegador moderno (Chrome/Chromium/Firefox) para verificación visual mobile-first y escritorio.

---

## 2. Validación Automatizada (Dominio + Adaptadores + Contrato de Extensión)

Ejecutar desde la raíz del repositorio:

```bash
npm test
```

### Resultado esperado

1. **Suite de Fase 1 (regresión cero)**: Todos los tests en `tests/unit/` (deck, hierarchy, envido, hand, scoreboard, storage) y `tests/contract/hand-input-contract.test.js` pasan al 100%.
2. **Suite de adaptadores de Fase 2**:
   - `tests/unit/session-storage-adapter.test.js`: valida lectura/escritura en storage inyectado, degradación segura ante JSON truncado, `8` de oro, cartas duplicadas, puntajes `< 0` o `> 30`, `SecurityError` y `QuotaExceededError`.
   - `tests/unit/mesa-store.test.js`: valida selección `0/3..3/3`, rechazo de duplicados y 4ta carta, evaluación completa (`0`–`13`, envido sin Flor, `mata`/`empata`/`pierde`), anotador `0`–`30` con transición `15↔16`, no-ops en `0` y `30`, `deshacer` y `reiniciar`.
   - `tests/unit/presentation-formatter.test.js`: valida etiquetas legibles de jerarquía, envido sin Flor, extremos `4` (`mata: 0`, `empata: 3`) y `1` de espada (`mata: 39`, `empata: 0`, `pierde: 0`), cajas de fósforos con `alt` descriptivo y sanitización de payloads XSS (`<script>`, `<img onerror=...>`).
   - `tests/unit/audio-controller.test.js`: valida manejo de promesas rechazadas en `.play()`, reinicio sin superposición y silencio en no-ops.
   - `tests/contract/scanner-extension-contract.test.js`: valida que `MesaStore` acepta entradas de un mock `scanner` (3 cartas válidas) y `scanner-fallback` (precarga parcial `0..2` en el selector manual) sin tocar `src/domain/`.

---

## 3. Verificación Visual Real en Navegador (Móvil y Escritorio)

Levantar el servidor HTTP estático local (sin dependencias externas) desde la raíz del repositorio:

```bash
npm run dev
```

Abrir `http://localhost:4173/app/` (o el puerto informado por `scripts/dev-server.mjs`) y verificar los escenarios clave en **móvil (`375×667`)** y **escritorio (`1280×800`)**:

### Escenario A — Selector Manual y Evaluación (US1)
1. Confirmar `lang="es"` en `<html>` y ausencia de `user-scalable=no` / `maximum-scale=1.0` (el zoom funciona libremente).
2. Seleccionar `7` de oro, `5` de oro y `1` de espada; intentar pulsar una carta ya elegida (debe deseleccionar) y una cuarta carta con `3/3` (debe ignorarse con aviso claro).
3. Confirmar la mano y verificar:
   - Jerarquía individual visible (`0`–`13`) con texto + indicador visual (no solo color).
   - Envido exacto: `32` (sin mención ni cálculo de Flor).
   - Pestaña/selector "a qué mata": para `1` de espada muestra `39` en **mata**, `0` en **empata** y `0` en **pierde**; probar también con un `4` (`0` en **mata**, `3` en **empata**, `36` en **pierde**).
4. Acceder directamente a `#evaluacion` con sesión limpia y comprobar estado vacío claro con botón de retorno al selector.

### Escenario B — Anotador `0`–`30` (US2)
1. Desde `0`–`0`, pulsar `-` (no-op: sigue en `0`, sin audio ni entrada en historial; **Deshacer** sigue deshabilitado).
2. Sumar hasta `15` (`Malas (0–15)`) y luego a `16` (`Buenas (16–30)`), verificando cambio textual y visual de zona + fósforos con `alt`.
3. Pulsar **Deshacer** en `16`: debe regresar a `15` (`Malas (0–15)`).
4. Llegar a `30`: verificar anuncio textual de victoria y que pulsar `+` en `30` sea no-op seguro.
5. Pulsar **Reiniciar**: ambos equipos vuelven a `0` en `malas` con historial vacío.

### Escenario C — Persistencia Defensiva y Anti-XSS (US3)
1. Con una mano y marcador activos, recargar la página (`F5`) y confirmar restauración exacta.
2. En DevTools Console, inyectar datos corruptos y payloads XSS en `sessionStorage`:
   ```js
   sessionStorage.setItem('povtruco:v1:mano', '[{"numero":8,"palo":"<script>alert(1)</script>"}]');
   sessionStorage.setItem('povtruco:v1:anotador', '{"nosotros":999,"ellos":-5,"historial":[]}');
   ```
3. Recargar la página: la app debe degradar limpiamente a mano vacía y marcador `0`–`0`, sin errores en consola y con `0` ejecuciones de script.

---

## 4. Compuerta de Integridad Baseline

Verificar que ningún archivo dentro de `docs/baseline/` fue modificado:

```bash
git status -- docs/baseline/
```

Resultado esperado: sin cambios (salida vacía).
