# Contract: Puntos de Extensión Futuros (Fuera de Implementación en Fase 1)

**Feature**: `001-dominio-puro-anotador`  
**Status**: Documentado para diseño — NO implementar en Fase 1.

## 1. Adaptador de Selector Manual (UI Actual HTML/JS o Isla Futura)

Cualquier selector manual produce `CartaInput[]` (3 elementos `{ numero, palo }` con `numero` como `number` estricto) y delega completamente en el núcleo:

```text
Selector Manual (UI) ──[CartaInput[3]]──► evaluarMano(cartas) ──► EvaluacionMano
```

- La UI nunca debe recalcular jerarquía, envido ni "a qué mata".
- La UI nunca debe inferir `numero` o `peso` desde `dataset.*` sin parseo y validación estricta, ni inyectar datos de `sessionStorage` en `innerHTML`.

## 2. Futuro Adaptador de Escáner por Cámara / OCR con Fallback Manual

Fuera de alcance en Fase 1. Cuando se especifique en una fase posterior, se conectará al mismo contrato `Carta[]` sin modificar `src/domain/`:

```text
Cámara / OCR Adapter
  ├─► detección completa (3 cartas con confianza suficiente) ──► CartaInput[3] ──► evaluarMano(cartas)
  └─► detección parcial / baja confianza ──► Fallback Selector Manual (completa/corrige) ──► CartaInput[3] ──► evaluarMano(cartas)
```

- El dominio puro permanece 100% agnóstico al origen (`manual` vs `scanner` vs `scanner+manual`).
- Las validaciones de `validarMano(cartas)` protegen al núcleo frente a duplicados o lecturas inválidas del OCR (ej. detectar un `8` o dos cartas iguales).

## 3. Futura Migración a Astro / PWA y Persistencia en `localStorage`

Fuera de alcance en Fase 1:
- **Astro / PWA**: Al estar escrito en ESM estándar sin imports de DOM ni `window`, `src/domain/` podrá importarse directamente desde componentes/islas de Astro o Service Workers sin refactorizar reglas.
- **`localStorage` y modalidad 15 puntos**: Requieren especificación y ADR propios antes de habilitarse (Principios I, VI y VIII). El helper `cargarDesdeStorage` / `guardarEnStorage` ya acepta cualquier backend compatible con Web Storage, pero en Fase 1 la política vigente es solo `sessionStorage` (baseline) o estado en memoria.
