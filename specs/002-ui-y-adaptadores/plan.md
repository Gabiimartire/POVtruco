# Implementation Plan: Interfaz de Mesa y Adaptadores de POVtruco (Fase 2)

**Branch**: `002-ui-y-adaptadores` | **Date**: 2026-12-25 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-ui-y-adaptadores/spec.md`

## Summary

Conectar de forma limpia y desacoplada las 34 exportaciones del núcleo puro de dominio (`src/domain/index.js`) a una interfaz mobile-first accesible y segura mediante una **SPA ligera en HTML5 + CSS3 + ES Modules nativos** (decisión explícita y reversible documentada en [docs/decisions/0002-astro-isla-vs-spa.md](../../docs/decisions/0002-astro-isla-vs-spa.md), preparada para encapsularse como isla única de mesa en Astro o evolucionar a PWA en fases futuras). La solución incorpora: (1) una capa de adaptadores testeables en `src/adapters/` (estado explícito de mesa, selector manual de 3 cartas distintas, persistencia defensiva vía `src/domain/storage.js` sobre `sessionStorage`, formateadores accesibles independientes del color y controlador defensivo de audio), (2) una capa de renderizado seguro en `src/ui/` que elimina por construcción cualquier vector XSS (cero `innerHTML` de entradas/storage) y reemplaza los CDNs sin SRI del baseline por CSS propio, y (3) el contrato/punto de extensión `HandInputAdapter` hacia `003-escaner-cartas`, manteniendo cámara y OCR estrictamente fuera de implementación en esta fase y sin modificar `docs/baseline/`.

## Technical Context

**Language/Version**: JavaScript ES2022+ (Native ESM, `"type": "module"`) con contratos JSDoc, HTML5 semántico (`lang="es"`) y CSS3 moderno (custom properties, Grid/Flexbox); Node.js `v24.19.0` (`>= 20.0.0`).

**Primary Dependencies**: Ninguna dependencia externa (`0` paquetes de runtime, `0` dependencias de desarrollo, `0` CDNs externos).

**Storage**: Estado explícito en memoria (`MesaStore`) respaldado por `sessionStorage` a través de `src/adapters/session-storage-adapter.js` y `src/domain/storage.js` (`povtruco:v1:mano` y `povtruco:v1:anotador`), con degradación segura ante datos ausentes, corruptos o bloqueados. `localStorage` permanece fuera de alcance hasta spec + ADR dedicados.

**Testing**: `node:test` y `node:assert/strict` nativos de Node.js (`npm test` → `node --test`) para regresión de dominio + pruebas unitarias/contrato de adaptadores y formateo anti-XSS; complementado con verificación visual real en navegador (`375×667` y `1280×800`) servida por un servidor estático local cero-dependencias (`scripts/dev-server.mjs`).

**Target Platform**: Navegadores modernos móviles y de escritorio (SPA estática *client-side* 100% local, sin backend ni telemetría) + Node.js para pruebas automatizadas.

**Project Type**: Aplicación web estática cliente (SPA ligera montable como isla única) sobre biblioteca pura de dominio existente (`src/domain/`).

**Performance Goals**: Respuesta de interacción en selector, evaluación y anotador `< 16 ms` (1 frame); flujo completo de selección y evaluación de 3 cartas en `< 15 s` en móvil (SC-001); suite automatizada `npm test` en `< 2 s`.

**Constraints**:
- Fuente única de verdad: consumir exclusivamente `src/domain/index.js` (34 exportaciones) sin duplicar reglas de juego en la UI.
- Sin Flor, sin modalidad a 15 puntos, sin exclusión de cartas propias en "a qué mata", sin estrategia de cantos.
- Escáner por cámara/OCR fuera de implementación (solo contrato/punto de extensión hacia `003-escaner-cartas`).
- Prohibido `innerHTML` / `outerHTML` / `insertAdjacentHTML` con datos de usuario o almacenamiento; prohibido inferir estado desde el DOM o `dataset.*`.
- Zoom siempre habilitado (`viewport` sin `user-scalable=no` ni `maximum-scale=1.0`), `lang="es"`, `alt` descriptivo, contraste legible y comunicación independiente del color.
- Prohibido modificar cualquier archivo en `docs/baseline/`.

**Scale/Scope**: 1 ADR (`docs/decisions/0002-astro-isla-vs-spa.md`), 5 módulos de adaptadores en `src/adapters/`, 5 módulos de UI segura en `src/ui/`, actualización accesible de `app/index.html` y `app/style.css` (con limpieza/redirección de páginas legacy en `app/pages/`), 1 servidor estático local mínimo (`scripts/dev-server.mjs`) y 5 nuevas suites de prueba en `tests/`.

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-checked after Phase 1 design.*

| Principio | Gate / Requisito | Estado Pre-Diseño | Estado Post-Diseño | Evidencia en el Plan |
|---|---|---|---|---|
| **I. Exactitud Reglas Truco** | Baraja 40 cartas, jerarquía `0`–`13`, envido sin Flor, "a qué mata" con `mata`/`empata`/`pierde`, anotador `0`–`30` (`malas` `0`–`15`, `buenas` `16`–`30`), sin variantes no aprobadas. | PASS | PASS | `contracts/ui-adapters.md` §1 mapea las 34 exportaciones de `src/domain/index.js` como SSOT sin lógica duplicada. |
| **II. Calidad y Simplicidad (YAGNI)** | Cero dependencias innecesarias, SSOT, inmutabilidad, tipos numéricos estrictos, higiene del repo sin código muerto ni CDNs duplicados. | PASS | PASS | ADR 0002 elige SPA ESM nativa (`0` deps, `0` CDNs), manteniendo `src/domain/` intacto y eliminando scripts/CDNs legacy. |
| **III. Arquitectura y Separación** | Separación dominio / adaptadores / UI; estado explícito en memoria; rutas coherentes con manejo de estado vacío; evolución controlada con ADR previo. | PASS | PASS | `src/adapters/mesa-store.js` (estado explícito), `mountMesaApp` reversible a isla Astro, ADR 0002 y `contracts/scanner-extension-point.md`. |
| **IV. UX y Prioridad Móvil** | Mobile-first sin solapamientos, zoom habilitado, `lang="es"`, controles semánticos, `alt` en fósforos, estados independientes del color, audio defensivo y verificación visual real. | PASS | PASS | `research.md` §3 y §6, `data-model.md` §2–§3 (`etiquetaZona`, `etiquetaNivel`, `alt` de fósforos) y `quickstart.md` §3 (`375×667` y `1280×800`). |
| **V. Testing Obligatorio** | Regresión de dominio + pruebas automatizadas de adaptadores, persistencia corrupta, XSS, no-ops en `0`/`30` y contrato de escáner. | PASS | PASS | `quickstart.md` §2 con 5 suites nuevas sobre `node:test` + suites existentes de Fase 1. |
| **VI. Seguridad y Privacidad** | Ejecución 100% local sin telemetría; prevención de XSS (sin `innerHTML` de entradas/storage); validación defensiva vía `storage.js`; eliminación de CDNs sin SRI. | PASS | PASS | `src/ui/dom.js` (`textContent` + nodos DOM), `src/adapters/session-storage-adapter.js` sobre `src/domain/storage.js`, `0` CDNs. |
| **VII. Spec-Driven Development** | Trazabilidad completa a `spec.md`; preservación intacta de `docs/baseline/`. | PASS | PASS | Compuerta `git status -- docs/baseline/` en `quickstart.md` §4 y cobertura de FR-001..FR-015. |
| **VIII. Documentación y ADRs** | ADR formal `docs/decisions/0002-astro-isla-vs-spa.md` antes de implementar el shell; documentación sincronizada con la realidad. | PASS | PASS | `docs/decisions/0002-astro-isla-vs-spa.md` redactado con matriz comparativa, decisión explícita y ruta de reversión. |

**Gate Result**: PASS (0 violaciones).

## Project Structure

### Documentation (this feature)

```text
docs/
├── baseline/                                        # SOLO LECTURA — prohibido modificar
└── decisions/
    ├── 0001-dominio-puro-esm-y-node-test.md         # ADR Fase 1 (existente)
    └── 0002-astro-isla-vs-spa.md                    # ADR Fase 2: Astro (portal + isla) vs. SPA/PWA

specs/002-ui-y-adaptadores/
├── spec.md                                          # Especificación aprobada
├── plan.md                                          # Este archivo (/speckit-plan)
├── research.md                                      # Decisiones técnicas y alternativas evaluadas
├── data-model.md                                    # EstadoMesaUI, View Models, persistencia y contrato de entrada
├── quickstart.md                                    # Guía de validación automatizada y visual en navegador
├── contracts/
│   ├── ui-adapters.md                               # Mapeo de las 34 exportaciones de src/domain/index.js y APIs de adaptadores
│   └── scanner-extension-point.md                   # Contrato HandInputAdapter hacia 003-escaner-cartas (sin implementar OCR)
└── tasks.md                                         # Salida futura de /speckit-tasks
```

### Source Code (repository root)

```text
package.json                                         # Agregar script "dev": "node scripts/dev-server.mjs" (0 dependencias)

scripts/
└── dev-server.mjs                                   # Servidor HTTP estático mínimo (node:http) para servir app/ y src/ en local

src/
├── domain/                                          # Núcleo puro Fase 1 (sin cambios funcionales; SSOT de 34 exportaciones)
│   └── index.js
├── adapters/                                        # Capa desacoplada y testeable en Node.js (sin DOM)
│   ├── session-storage-adapter.js                   # Persistencia defensiva en sessionStorage vía src/domain/storage.js
│   ├── mesa-store.js                                # Estado explícito de mesa (selector, evaluación, anotador, navegación)
│   ├── manual-hand-adapter.js                       # Implementación Fase 2 de HandInputAdapter (selector manual de 3 cartas)
│   ├── presentation-formatter.js                    # View Models accesibles (0–13, envido sin Flor, mata/empata/pierde, fósforos)
│   └── audio-controller.js                          # Reproducción defensiva de app/sounds/ (sin superposición ni no-ops)
└── ui/                                              # Capa de presentación segura anti-XSS (montable como isla única)
    ├── dom.js                                       # Helpers DOM seguros (createElement + textContent; cero innerHTML)
    ├── app.js                                       # mountMesaApp(root, deps): shell SPA, navegación accesible y hash-routing
    └── views/
        ├── selector-view.js                         # Grilla de 40 cartas (0/3..3/3), unicidad, deselección y confirmación
        ├── evaluacion-view.js                       # Jerarquía 0–13, envido sin Flor, "a qué mata" y estado vacío seguro
        └── anotador-view.js                         # Marcador 0–30, malas/buenas textual, fósforos con alt, deshacer, reiniciar

app/
├── index.html                                       # Shell SPA único (lang="es", zoom habilitado, 0 CDNs, <script type="module">)
├── style.css                                        # Estilos mobile-first accesibles (contraste AA, táctil >= 44px, tema mesa)
├── img/                                             # Activos existentes (fosforo0.png .. fosforo5.png) reutilizados con alt
├── sounds/                                          # Activos existentes reutilizados por audio-controller.js
└── pages/                                           # Limpieza/redirección ordenada de rutas legacy hacia ../index.html#...

tests/
├── unit/
│   ├── (existentes de Fase 1: deck, hierarchy, envido, hand, scoreboard, storage)
│   ├── session-storage-adapter.test.js              # Persistencia válida, corrupción, storage bloqueado y payloads XSS
│   ├── mesa-store.test.js                           # Flujos de selector, evaluación, anotador 0–30, undo y no-ops en topes
│   ├── presentation-formatter.test.js               # Etiquetas 0–13, envido sin Flor, extremos 4 y 1-espada, fósforos y anti-XSS
│   └── audio-controller.test.js                     # Rechazos .play(), no superposición y silencio en no-ops
└── contract/
    ├── hand-input-contract.test.js                  # Existente de Fase 1
    └── scanner-extension-contract.test.js           # Contrato HandInputAdapter hacia 003-escaner-cartas (mock scanner + fallback)
```

**Structure Decision**: Se separa estrictamente la lógica de coordinación/adaptación (`src/adapters/`, 100% testeable en Node.js sin DOM) de la capa de renderizado DOM seguro (`src/ui/`) y del shell estático (`app/`), manteniendo intacto `src/domain/` como fuente única de verdad. Esta estructura respeta el ADR 0002: hoy se sirve como SPA ligera cero-dependencias desde `app/index.html` y mañana `mountMesaApp` puede montarse directamente como la isla única de mesa en Astro o extenderse a PWA sin refactorizar dominio ni adaptadores.

## Complexity Tracking

No hay violaciones constitucionales que requieran justificación. Todas las decisiones respetan YAGNI, cero dependencias externas, prevención de XSS y evolución tecnológica reversible.
