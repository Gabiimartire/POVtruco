# Quickstart & Validation Guide: Núcleo Puro de Dominio y Anotador (Fase 1)

**Feature**: `001-dominio-puro-anotador`  
**Date**: 2026-12-25

## Prerrequisitos

- Node.js `>= 20` (verificado en entorno con Node.js `v24.19.0`).
- Sin dependencias externas (`npm install` no es necesario).

## Ejecución de la Suite de Pruebas

Desde la raíz del repositorio (`/home/estudiante/POVtruco`):

```bash
npm test
# equivalente directo:
node --test
```

## Escenarios de Validación Obligatorios

Al ejecutar `npm test`, la suite debe pasar al 100% sin navegador ni DOM, verificando:

1. **Baraja de 40 cartas (`tests/unit/deck.test.js`)**
   - Exactamente 40 cartas (4 palos × 10 números válidos).
   - Rechazo de `8`, `9`, comodines, números fuera de rango y strings como `"4"`.
   - Inmutabilidad de `MAZO_40` y de cada `Carta`.

2. **Jerarquía de 14 niveles y "A qué mata" (`tests/unit/hierarchy.test.js`)**
   - `4` (cualquier palo) tiene `peso === 0` (tipo estricto `number`), `mata.length === 0`, `empata.length === 3`, `pierde.length === 36`.
   - `1` de espada tiene `peso === 13`, `mata.length === 39`, `empata.length === 0`, `pierde.length === 0`.
   - Empates explícitos (`empata`) para todos los niveles con más de 1 carta (`4`, `5`, `6`, `7` falsos, `10`, `11`, `12`, `1` falsos, `2`, `3`) y `mata + empata + pierde === 39` para las 40 cartas.

3. **Envido inmutable y sin Flor (`tests/unit/envido.test.js`)**
   - 2 cartas del mismo palo (ej. `7-oro`, `5-oro`, `1-espada` → `32`).
   - 3 cartas del mismo palo con figuras (ej. `12-copa`, `6-copa`, `4-copa` → `30`; `10-oro`, `11-oro`, `12-oro` → `20`), verificando ausencia total de lógica/campo de Flor.
   - 3 palos distintos (ej. `10-oro`, `7-basto`, `3-espada` → `7`; tres figuras de palos distintos → `0`).
   - No mutación: el arreglo original de la mano y sus objetos conservan exactamente el mismo orden y referencias/valores tras calcular envido y evaluar la mano.

4. **Contrato agnóstico `Carta[]` (`tests/unit/hand.test.js` y `tests/contract/hand-input-contract.test.js`)**
   - Resultados idénticos para una mano proveniente de un selector manual simulado y de un adaptador de escáner simulado (incluyendo fallback manual).
   - Rechazo controlado ante manos de 0, 1, 2 o 4 cartas, cartas duplicadas o tipos incorrectos.

5. **Anotador 0–30 con undo (`tests/unit/scoreboard.test.js`)**
   - Límites exactos: `0` (no baja a negativo), `15` (`malas`), `16` (`buenas`), `30` (`buenas`, `gano === true`, no desborda).
   - Transiciones `15 → 16` y `16 → 15` (tanto por resta como por `deshacer`).
   - `deshacer` paso a paso hasta el estado inicial y comportamiento seguro (no-op) con historial vacío o tras intentos en los topes `0` y `30`.

6. **Validación segura de persistencia y anti-XSS (`tests/unit/storage.test.js`)**
   - Round-trip válido de mano y anotador con storage simulado (interfaz compatible con `sessionStorage`).
   - Degradación segura ante JSON inválido, `null`, cartas inexistentes, puntajes negativos/mayores a 30, strings en campos numéricos y cargas con payloads XSS (`<script>`, atributos HTML).

## Verificación de Integridad Constitucional

Antes de dar por cerrada la implementación:

```bash
git status --short docs/baseline/
```

La salida DEBE estar vacía (ningún archivo en `docs/baseline/` modificado).
