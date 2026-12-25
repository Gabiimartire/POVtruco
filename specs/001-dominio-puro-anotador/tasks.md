# Tasks: Núcleo Puro de Dominio y Anotador de POVtruco (Fase 1)

**Input**: Design documents from `/specs/001-dominio-puro-anotador/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/domain-api.md`, `contracts/extension-points.md`, `quickstart.md`  
**Governance**: `.specify/memory/constitution.md` (Principios I–VIII)

**Tests**: Obligatorios por Principio V de la Constitución y `spec.md`. Toda la suite se ejecuta con `node:test` y `node:assert/strict` (cero dependencias externas) siguiendo enfoque TDD (escribir y confirmar fallo antes de implementar). Las tareas de pruebas de **casos borde** requeridos están marcadas explícitamente con **[CASOS BORDE]**.

**Alcance excluido (NO implementar en estas tareas)**: migración a Astro, escáner por cámara/OCR, detección o cálculo de Flor, modalidad a 15 puntos, estrategia de cantos (Truco/Retruco/Vale Cuatro), exclusión de cartas propias en "a qué mata" y persistencia en `localStorage`. Prohibido modificar cualquier archivo en `docs/baseline/`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Puede ejecutarse en paralelo (archivos distintos, sin dependencia de tareas incompletas).
- **[Story]**: Historia de usuario a la que pertenece la tarea (`[US1]`, `[US2]`, `[US3]`). Sin etiqueta en Setup, Foundational y Polish.
- Cada tarea especifica rutas exactas de archivo y restricciones de dominio verificables.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Inicializar la configuración mínima ESM nativa con cero dependencias y la estructura de directorios para `src/domain/` y `tests/`.

- [X] T001 Crear `package.json` en la raíz del repositorio con `"type": "module"`, script `"test": "node --test"` y cero dependencias externas (runtime y dev)
- [X] T002 [P] Crear la estructura de directorios `src/domain/`, `tests/unit/` y `tests/contract/` sin modificar `app/` ni `docs/baseline/`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Implementar y verificar la Fuente Única de Verdad (SSOT) de la baraja española de 40 cartas (`src/domain/deck.js`), requisito bloqueante para toda evaluación de mano, jerarquía, envido y validación de persistencia.

**⚠️ CRITICAL**: Ninguna historia de usuario puede completarse antes de cerrar esta fase.

- [X] T003 Escribir pruebas unitarias **[CASOS BORDE]** con `node:test` + `node:assert/strict` en `tests/unit/deck.test.js` cubriendo: exactamente 40 cartas en `MAZO_40`, 4 palos (`'oro'`, `'copa'`, `'espada'`, `'basto'`) × 10 números (`1, 2, 3, 4, 5, 6, 7, 10, 11, 12`), rechazo estricto de `8`, `9`, `0`, negativos, decimales, comodines y strings numéricos (`"4"`, `"1"`), ignorar `peso`/`envido` externos falsos en `normalizarCarta`, e inmutabilidad (`Object.isFrozen`) de `PALOS`, `NUMEROS_VALIDOS`, `MAZO_40` y cada `Carta`
- [X] T004 Implementar el módulo SSOT `src/domain/deck.js` con contratos JSDoc exportando las constantes congeladas `PALOS` (`readonly ['oro', 'copa', 'espada', 'basto']`), `NUMEROS_VALIDOS` (`readonly [1, 2, 3, 4, 5, 6, 7, 10, 11, 12]`), `MAZO_40` (40 objetos `Carta` congelados con `id: "${numero}-${palo}"`, `numero` entero estricto, `palo`, `peso` entero `0..13` según tabla oficial de 14 niveles y `envido` entero `0..7`) y las funciones puras `crearMazo`, `esPaloValido`, `esNumeroValido`, `obtenerCarta` y `normalizarCarta`

**Checkpoint**: `node --test tests/unit/deck.test.js` pasa al 100%; la baraja SSOT congelada está lista para las historias de usuario.

---

## Phase 3: User Story 1 - Selección y evaluación completa de una mano de Truco (Priority: P1) 🎯 MVP

**Goal**: Proveer evaluación determinista, pura e inmutable de una mano de 3 cartas distintas: jerarquía oficial de 14 niveles (`0`–`13`), consulta "a qué mata" con clasificación explícita `mata` / `empata` / `pierde` contra las otras 39 cartas de la baraja y cálculo exacto de envido sin Flor y sin mutar la mano original.

**Independent Test**: Ejecutar `node --test tests/unit/hierarchy.test.js tests/unit/envido.test.js tests/unit/hand.test.js` en Node.js puro sin DOM ni navegador, verificando los 14 niveles, `4` (peso `0`), `1` de espada (peso `13`), empates `"empata"`, envido (2 cartas, 3 cartas con figuras, 3 palos distintos), ausencia de Flor y 0 mutaciones sobre la entrada.

### Tests for User Story 1 ⚠️

> **NOTE**: Escribir estas pruebas primero y verificar que fallen antes de implementar cada módulo.

- [X] T005 [P] [US1] Escribir pruebas unitarias **[CASOS BORDE]** en `tests/unit/hierarchy.test.js` con `node:test` + `node:assert/strict` cubriendo: los 14 niveles oficiales (`0`–`13` con tipo estricto `number`), `4` (cualquier palo) con `peso === 0` (`mata.length === 0`, `empata.length === 3`, `pierde.length === 36`), `1` de espada con `peso === 13` (`mata.length === 39`, `empata.length === 0`, `pierde.length === 0`), empates `"empata"` en `compararCartas` y `consultarAQueMata` para todos los niveles con múltiples cartas (`4`, `5`, `6`, `7` falsos, `10`, `11`, `12`, `1` falsos, `2`, `3`), y la invariante `mata.length + empata.length + pierde.length === 39` con intersección vacía y sin incluir la propia carta para las 40 cartas
- [X] T006 [P] [US1] Escribir pruebas unitarias **[CASOS BORDE]** en `tests/unit/envido.test.js` con `node:test` + `node:assert/strict` cubriendo: `obtenerValorEnvidoCarta` (`1..7` nominal y `10, 11, 12` → `0`), envido de 2 cartas del mismo palo (ej. `7-oro`, `5-oro`, `1-espada` → `32`), envido de 3 cartas del mismo palo con figuras (ej. `12-copa`, `6-copa`, `4-copa` → `30`; `10-oro`, `11-oro`, `12-oro` → `20`), envido de 3 palos distintos (ej. `10-oro`, `7-basto`, `3-espada` → `7`; tres figuras de palos distintos → `0`), ausencia total de campo o lógica de Flor en el resultado, y **no mutación** estricta (orden y referencias/valores intactos de la mano original)
- [X] T007 [P] [US1] Escribir pruebas unitarias **[CASOS BORDE]** en `tests/unit/hand.test.js` con `node:test` + `node:assert/strict` cubriendo: `validarMano` y `crearMano` (aceptación de exactamente 3 cartas distintas en orden preservado; rechazo de `0`, `1`, `2` o `4` cartas, duplicados como dos `1-espada`, cartas inválidas `8`/`9` y tipos string), y `evaluarMano` devolviendo `{ mano, jerarquia, envido, comparaciones }` congelado sin mutar el arreglo ni los objetos de entrada

### Implementation for User Story 1

- [X] T008 [P] [US1] Implementar `src/domain/hierarchy.js` exportando `obtenerPesoCarta(carta)`, `compararCartas(cartaA, cartaB)` (`'mata' | 'empata' | 'pierde'`) y `consultarAQueMata(carta, mazo = MAZO_40)` devolviendo `{ carta, mata, empata, pierde }` congelado contra las otras 39 cartas (sin excluir otras cartas de la mano, comparaciones numéricas estrictas que tratan `peso === 0` como válido)
- [X] T009 [P] [US1] Implementar `src/domain/envido.js` exportando `obtenerValorEnvidoCarta(carta)` y `calcularEnvido(mano)` devolviendo `{ puntos, cartasUsadas, tieneEnvidoDePalo }` congelado, operando sobre copias defensivas (`[...mano]`) para garantizar 0 mutaciones y sin implementar detección ni cálculo de Flor
- [X] T010 [US1] Implementar `src/domain/hand.js` (depende de T004, T008, T009) exportando `validarMano(cartas)`, `crearMano(cartas)` y `evaluarMano(cartas)` aceptando el contrato agnóstico `CartaInput[]` (`{ numero, palo }`, 3 cartas distintas) y devolviendo `EvaluacionMano` congelado sin mutar la entrada

**Checkpoint**: User Story 1 (MVP) completamente funcional y verificable en verde ejecutando `node --test tests/unit/deck.test.js tests/unit/hierarchy.test.js tests/unit/envido.test.js tests/unit/hand.test.js`.

---

## Phase 4: User Story 2 - Seguimiento seguro del puntaje en el anotador con deshacer (Priority: P2)

**Goal**: Implementar el anotador inmutable de `0` a `30` puntos (`malas` `0`–`15`, `buenas` `16`–`30`) para dos equipos (`'nosotros'`, `'ellos'`) con suma/resta acotadas, detección explícita de ganador en `30`, reinicio y `deshacer` (undo) paso a paso sin entradas espurias.

**Independent Test**: Ejecutar `node --test tests/unit/scoreboard.test.js` verificando los límites `0`, `15`, `16` y `30`, las transiciones `malas`/`buenas`, bloqueo de negativos y desbordes, y la reversión paso a paso con `deshacer`.

### Tests for User Story 2 ⚠️

- [X] T011 [P] [US2] Escribir pruebas unitarias **[CASOS BORDE]** en `tests/unit/scoreboard.test.js` con `node:test` + `node:assert/strict` cubriendo: límites exactos `0` (`malas`, sin negativos al restar `1` o más), `15` (último punto de `malas`), `16` (primer punto de `buenas`), `30` (`buenas`, `gano === true`, `ganador === equipo`, sin desborde al sumar desde `29` o `30`), no-ops en topes `0` y `30` sin ensuciar `historial`, `deshacer` (undo) paso a paso incluyendo retorno `16 → 15` (`buenas` a `malas`) y undo seguro con historial vacío, `reiniciarAnotador`, rechazo de `equipo` inválido o `cantidad` no entera/no positiva, e inmutabilidad (`Object.isFrozen`) de todos los estados previos

### Implementation for User Story 2

- [X] T012 [US2] Implementar `src/domain/scoreboard.js` exportando las constantes `PUNTAJE_MINIMO = 0`, `PUNTAJE_LIMITE_MALAS = 15`, `PUNTAJE_INICIO_BUENAS = 16`, `PUNTAJE_MAXIMO = 30`, `EQUIPOS = Object.freeze(['nosotros', 'ellos'])` y las funciones puras inmutables `clasificarZona(puntos)`, `crearAnotador(inicial)`, `sumarPuntos(estado, equipo, cantidad = 1)`, `restarPuntos(estado, equipo, cantidad = 1)`, `deshacer(estado)` y `reiniciarAnotador()` (solo modalidad 30 puntos, sin modalidad 15 puntos)

**Checkpoint**: User Story 2 completamente funcional y verificable en verde con `node --test tests/unit/scoreboard.test.js`.

---

## Phase 5: User Story 3 - Contrato agnóstico de entrada de mano y validación segura de datos (Priority: P3)

**Goal**: Garantizar que el núcleo acepte `Carta[]` de forma idéntica desde un selector manual o un futuro adaptador de escáner con fallback manual (sin implementar escáner/OCR) y proveer serialización/deserialización segura con validación estricta de esquemas, degradación limpia ante persistencia corrupta y sanitización anti-XSS (agnóstica a `sessionStorage` en baseline, sin `localStorage`).

**Independent Test**: Ejecutar `node --test tests/unit/storage.test.js tests/contract/hand-input-contract.test.js` verificando equivalencia determinista de entradas simuladas, degradación segura ante datos corruptos/fuera de rango y neutralización de payloads XSS.

### Tests for User Story 3 ⚠️

- [X] T013 [P] [US3] Escribir pruebas unitarias **[CASOS BORDE]** de validación anti-XSS y persistencia en `tests/unit/storage.test.js` con `node:test` + `node:assert/strict` cubriendo: `sanitizarTextoSeguro(valor, maxLongitud = 64)` frente a payloads XSS (`<script>alert(1)</script>`, atributos HTML, `<`, `>`, `"`, `'`, `` ` ``, caracteres de control y truncado a `maxLongitud`), round-trip de `serializarMano`/`deserializarMano` y `serializarAnotador`/`deserializarAnotador`, degradación segura (sin excepciones no controladas) ante JSON malformado, `null`, strings vacíos, cartas inexistentes (`8`, `9`), puntajes fuera de rango (`-5`, `45`), tipos erróneos (números como strings `"15"`), historial corrupto y errores de acceso/cuota en un storage mock compatible con `{ getItem, setItem }` (sin usar `localStorage`)
- [X] T014 [P] [US3] Escribir pruebas de contrato en `tests/contract/hand-input-contract.test.js` con `node:test` + `node:assert/strict` verificando que `evaluarMano(cartas)` produce resultados profundamente idénticos y deterministas al recibir `CartaInput[]` desde un productor de selector manual simulado y desde un adaptador de escáner simulado con fallback manual (sin implementar OCR/cámara), rechazando lecturas duplicadas o cartas inválidas (`8`, `9`, tipos no numéricos) y preservando no mutación

### Implementation for User Story 3

- [X] T015 [US3] Implementar `src/domain/storage.js` (depende de T010 y T012) exportando `sanitizarTextoSeguro(valor, maxLongitud = 64)`, `serializarMano(mano)`, `deserializarMano(rawJson)`, `serializarAnotador(estado)`, `deserializarAnotador(rawJson)`, `cargarDesdeStorage(storage, clave, deserializador, fallback)` y `guardarEnStorage(storage, clave, valor, serializador)` sin referenciar `window`, `document`, `sessionStorage` ni `localStorage` directamente

**Checkpoint**: User Story 3 completamente funcional y verificable en verde con `node --test tests/unit/storage.test.js tests/contract/hand-input-contract.test.js`.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Exponer el punto de entrada unificado del núcleo puro (`src/domain/index.js`), documentar el ADR constitucional y ejecutar las compuertas finales de calidad e integridad.

- [X] T016 Implementar el barrel de exportación unificada `src/domain/index.js` (depende de T004, T008, T009, T010, T012 y T015) re-exportando la API pública completa de `deck.js`, `hierarchy.js`, `envido.js`, `hand.js`, `scoreboard.js` y `storage.js`
- [X] T017 [P] Crear el ADR `docs/decisions/0001-dominio-puro-esm-y-node-test.md` documentando contexto, opciones evaluadas, decisión y consecuencias de adoptar módulos ESM puros en `src/domain/` con JSDoc y `node:test` + `node:assert/strict` (Principio VIII)
- [X] T018 Validar el punto de entrada unificado `src/domain/index.js` y la pureza del dominio (cero referencias a `window`, `document`, `localStorage`, CSS, frameworks, Flor, modalidad 15 puntos o cantos) y ejecutar la suite completa con `npm test` verificando 100% de pruebas en verde según `specs/001-dominio-puro-anotador/quickstart.md`
- [X] T019 Verificar integridad constitucional final ejecutando `git status --short docs/baseline/` para confirmar que ningún archivo en `docs/baseline/` fue modificado (Principio VII / FR-016)

---

## Dependencies & Execution Order

### Phase Dependencies

```text
Phase 1: Setup (T001–T002)
   │
   ▼
Phase 2: Foundational — deck.js SSOT (T003–T004)  [BLOCKS ALL STORIES]
   │
   ├──────────────────────────────────────┐
   ▼                                      ▼
Phase 3: US1 — Mano/Jerarquía/Envido   Phase 4: US2 — Anotador 0–30 + Undo
(T005–T010) 🎯 MVP                     (T011–T012)
   │                                      │
   └──────────────────┬───────────────────┘
                      ▼
Phase 5: US3 — Contrato Carta[] + Persistencia/Anti-XSS (T013–T015)
                      │
                      ▼
Phase 6: Polish — index.js, ADR y Compuertas Finales (T016–T019)
```

### User Story & Module Dependencies

- **Foundational (`deck.js`)**: Sin dependencias previas de dominio; bloquea a `hierarchy.js`, `envido.js`, `hand.js` y `storage.js`.
- **US1 (`hierarchy.js`, `envido.js`, `hand.js`)**: Depende de Phase 2 (`deck.js`). Dentro de US1, `hierarchy.js` (T008) y `envido.js` (T009) son paralelos; `hand.js` (T010) depende de ambos.
- **US2 (`scoreboard.js`)**: Independiente de US1; puede ejecutarse en paralelo con US1 en cuanto termine Phase 1/2.
- **US3 (`storage.js` + contrato `Carta[]`)**: `tests/contract/hand-input-contract.test.js` (T014) depende de US1 (`hand.js`); `src/domain/storage.js` (T015) depende de US1 (`hand.js`) y US2 (`scoreboard.js`) para validar y restaurar tanto `Mano` como `EstadoAnotador`.
- **Polish (`index.js` + ADR + validación)**: `src/domain/index.js` (T016) depende de los 6 módulos de `src/domain/`; el ADR (T017) puede redactarse en paralelo con T016.

---

## Parallel Execution Examples

### User Story 1 (MVP)

```bash
# 1. Escribir las tres suites unitarias de US1 en paralelo (TDD - fase roja):
Task T005: tests/unit/hierarchy.test.js
Task T006: tests/unit/envido.test.js
Task T007: tests/unit/hand.test.js

# 2. Implementar jerarquía y envido en paralelo (ambos dependen solo de deck.js):
Task T008: src/domain/hierarchy.js
Task T009: src/domain/envido.js

# 3. Integrar la evaluación completa de mano:
Task T010: src/domain/hand.js
```

### User Story 2 y User Story 1 en paralelo

```bash
# Una vez completada Phase 2 (deck.js), US2 no depende de US1:
Branch/Worker A: Phase 3 (US1: T005–T010)
Branch/Worker B: Phase 4 (US2: T011–T012)
```

### User Story 3

```bash
# Escribir pruebas de almacenamiento/anti-XSS y pruebas de contrato en paralelo:
Task T013: tests/unit/storage.test.js
Task T014: tests/contract/hand-input-contract.test.js

# Implementar storage.js:
Task T015: src/domain/storage.js
```

---

## Implementation Strategy

### MVP First (Solo User Story 1)

1. Completar Phase 1 (Setup: `package.json` y estructura de carpetas).
2. Completar Phase 2 (Foundational: `deck.js` + `deck.test.js`).
3. Completar Phase 3 (US1: `hierarchy.js`, `envido.js`, `hand.js` + sus suites de casos borde).
4. **STOP & VALIDATE**: Ejecutar `node --test tests/unit/deck.test.js tests/unit/hierarchy.test.js tests/unit/envido.test.js tests/unit/hand.test.js` y confirmar 100% en verde.

### Incremental Delivery

1. Setup + Foundational → Baraja SSOT de 40 cartas verificada.
2. + User Story 1 → Núcleo de evaluación de mano de Truco listo (MVP).
3. + User Story 2 → Anotador inmutable `0`–`30` con `deshacer` listo.
4. + User Story 3 → Validación segura de persistencia/anti-XSS y contrato agnóstico `Carta[]` verificados.
5. + Polish → Barrel `src/domain/index.js`, ADR `0001`, suite completa `npm test` y verificación de `docs/baseline/` intacto.
