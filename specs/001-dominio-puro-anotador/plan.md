# Implementation Plan: Núcleo Puro de Dominio y Anotador de POVtruco (Fase 1)

**Branch**: `001-dominio-puro-anotador` | **Date**: 2026-12-25 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-dominio-puro-anotador/spec.md`

## Summary

Extraer y formalizar en módulos ESM puros (`src/domain/`) —totalmente desacoplados del DOM, CSS, `window` y frameworks— las reglas oficiales del Truco argentino (baraja española de 40 cartas, jerarquía estrictamente numérica de 14 niveles `0`–`13`, cálculo inmutable de envido sin Flor y consulta "a qué mata" con resultado `empata` explícito), el anotador inmutable de `0` a `30` puntos (`malas` `0`–`15`, `buenas` `16`–`30`) con `deshacer` (undo), el contrato agnóstico de entrada `Carta[]` y la validación segura de persistencia/anti-XSS. La verificación se ejecutará con `node:test` + `node:assert/strict` (cero dependencias externas) sobre Node.js nativo. La migración a Astro y el escáner por cámara quedan fuera de implementación en Fase 1, documentando únicamente sus puntos de extensión.

## Technical Context

**Language/Version**: JavaScript ES2022+ (Native ESM, `"type": "module"`) con contratos de tipo en JSDoc; ejecutado sobre Node.js `v24.19.0` (compatible con Node `>= 20` y navegadores modernos).

**Primary Dependencies**: Ninguna dependencia externa (`0` paquetes de runtime y `0` de desarrollo).

**Storage**: Estado explícito en memoria en los módulos puros; helpers de serialización/validación agnósticos en `src/domain/storage.js` compatibles con la interfaz Web Storage (`sessionStorage` en el baseline actual; `localStorage` fuera de alcance salvo spec + ADR futuros).

**Testing**: `node:test` y `node:assert/strict` nativos de Node.js (`npm test` → `node --test`).

**Target Platform**: Entorno JS estándar (Node.js para pruebas automatizadas y navegadores modernos / futuras islas de Astro o PWA como consumidores del núcleo).

**Project Type**: Biblioteca pura de dominio (`src/domain/`) dentro de una aplicación web estática existente (`app/`).

**Performance Goals**: Evaluación determinista de mano y operaciones del anotador en `< 1 ms`; ejecución completa de la suite de pruebas unitarias en `< 1 s`.

**Constraints**:
- Cero dependencias del DOM, CSS, `window` o frameworks en `src/domain/`.
- Inmutabilidad estricta (`Object.freeze`, copias defensivas en ordenamientos/filtrados) y tipos numéricos estrictos (`number`, nunca strings para `numero`, `peso`, `envido` o puntajes).
- Sin Flor, sin modalidad 15 puntos, sin estrategia de cantos, sin exclusión de cartas propias en "a qué mata".
- Prohibido modificar cualquier archivo en `docs/baseline/`.
- Prevención de XSS y degradación segura ante datos corruptos de almacenamiento.

**Scale/Scope**: 7 módulos puros en `src/domain/`, 7 archivos de pruebas unitarias y de contrato en `tests/`, 1 `package.json` mínimo y 1 ADR en `docs/decisions/`.

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-checked after Phase 1 design.*

| Principio | Gate / Requisito | Estado Pre-Diseño | Estado Post-Diseño | Evidencia en el Plan |
|-----------|------------------|-------------------|--------------------|----------------------|
| **I. Exactitud Reglas Truco** | Baraja 40 cartas, 14 niveles `0`–`13`, envido sin mutación, sin Flor, `empata` explícito en "a qué mata", anotador `0`–`30` malas/buenas. | PASS | PASS | `data-model.md` §1–§2 y `contracts/domain-api.md` §1–§5. |
| **II. Calidad y Simplicidad (YAGNI)** | Sin dependencias innecesarias, SSOT, tipos numéricos estrictos, inmutabilidad, funciones cohesivas. | PASS | PASS | ESM nativo + `node:test` (0 deps), `MAZO_40` SSOT en `deck.js`, `Object.freeze`. |
| **III. Arquitectura y Separación** | Lógica pura aislada de DOM/CSS; estado explícito; sin migración de stack no aprobada. | PASS | PASS | `src/domain/` sin imports de DOM/framework; extensión futura documentada en `contracts/extension-points.md`. |
| **IV. UX y Prioridad Móvil** | Estados semánticos independientes del color (`malas`/`buenas`, `mata`/`empata`/`pierde`, `ganador`). | PASS | PASS | Entidades devuelven etiquetas semánticas puras sin acoplar clases CSS ni colores. |
| **V. Testing Obligatorio** | Pruebas unitarias automatizadas con todos los casos borde (`4`, `1-espada`, empates, envido 2/3 cartas + figuras, no mutación, `0/15/16/30`, inválidos). | PASS | PASS | `quickstart.md` + 7 suites en `tests/unit/` y `tests/contract/`. |
| **VI. Seguridad y Privacidad** | Ejecución local sin telemetría; prevención de XSS; validación estricta de persistencia (`sessionStorage` en baseline, sin `localStorage`). | PASS | PASS | `src/domain/storage.js` con validación de esquema/tipos/rangos y sanitización de texto plano. |
| **VII. Spec-Driven Development** | Trazabilidad a `spec.md`; preservación intacta de `docs/baseline/`. | PASS | PASS | Plan derivado de `specs/001-dominio-puro-anotador/spec.md`; compuerta de verificación sobre `docs/baseline/`. |
| **VIII. Documentación y ADRs** | Registrar decisiones técnicas (módulos ESM y test runner) en `docs/decisions/`. | PASS | PASS | Incluye creación de `docs/decisions/0001-dominio-puro-esm-y-node-test.md`. |

**Gate Result**: PASS (0 violaciones).

## Project Structure

### Documentation (this feature)

```text
specs/001-dominio-puro-anotador/
├── plan.md                          # Este archivo (/speckit-plan)
├── research.md                      # Decisiones técnicas y alternativas evaluadas
├── data-model.md                    # Entidades, invariantes y transiciones de estado
├── quickstart.md                    # Guía de ejecución y validación de la suite
├── contracts/
│   ├── domain-api.md                # Contrato público de los módulos de src/domain/
│   └── extension-points.md          # Puntos de extensión (selector manual, escáner, Astro/PWA)
└── tasks.md                         # Salida futura de /speckit-tasks
```

### Source Code (repository root)

```text
package.json                         # Configuración mínima: "type": "module", script "test": "node --test"

src/
└── domain/
    ├── index.js                     # Exportación unificada del núcleo puro
    ├── deck.js                      # SSOT: PALOS, NUMEROS_VALIDOS, MAZO_40 y normalización de Carta
    ├── hierarchy.js                 # Jerarquía oficial 0–13, compararCartas y consultarAQueMata (mata/empata/pierde)
    ├── envido.js                    # Cálculo puro e inmutable de envido (2/3 cartas, figuras, 3 palos, sin Flor)
    ├── hand.js                      # Contrato agnóstico Carta[], validarMano, crearMano y evaluarMano
    ├── scoreboard.js                # Anotador inmutable 0–30 (malas 0–15, buenas 16–30), suma/resta/reset/undo
    └── storage.js                   # Validación estricta de persistencia, degradación segura y sanitización anti-XSS

tests/
├── unit/
│   ├── deck.test.js                 # 40 cartas, rechazo 8/9/comodines/tipos inválidos, inmutabilidad
│   ├── hierarchy.test.js            # 14 niveles, 4 (peso 0), 1-espada (peso 13), empates y partición de 39 cartas
│   ├── envido.test.js               # 2 cartas, 3 cartas con figuras, 3 palos distintos, sin Flor, no mutación
│   ├── hand.test.js                 # Validación de manos (duplicados, cardinalidad) y evaluación integral
│   ├── scoreboard.test.js           # Límites 0/15/16/30, transición malas/buenas, undo y no-ops en bordes
│   └── storage.test.js              # Persistencia válida, corrupción, tipos erróneos y payloads XSS
└── contract/
    └── hand-input-contract.test.js  # Contrato agnóstico Carta[] desde selector manual y adaptador de escáner simulado

docs/
├── baseline/                        # SOLO LECTURA — prohibido modificar
└── decisions/
    └── 0001-dominio-puro-esm-y-node-test.md  # ADR de arquitectura modular y elección del test runner

app/                                 # Baseline UI existente (sin migración a Astro ni cambios de escáner en Fase 1)
```

**Structure Decision**: Se adopta una estructura de biblioteca de dominio pura en `src/domain/` separada de la UI legacy en `app/`, acompañada de pruebas unitarias y de contrato en `tests/`. Esta separación garantiza reutilización directa tanto desde la interfaz actual HTML/JS como desde futuras islas de Astro, PWA o un adaptador de escáner con fallback manual, sin acoplar las reglas a la estructura de carpetas de `app/`.

## Complexity Tracking

No hay violaciones constitucionales que requieran justificación. Todas las decisiones respetan YAGNI, cero dependencias externas y evolución controlada.
