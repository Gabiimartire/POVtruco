# Research & Technical Decisions: Núcleo Puro de Dominio y Anotador (Fase 1)

**Feature**: `001-dominio-puro-anotador`  
**Date**: 2026-12-25  
**Spec**: [spec.md](spec.md)

## 1. Formato de Módulos y Lenguaje del Núcleo Puro

- **Decision**: JavaScript estándar en formato **ECMAScript Modules (ESM)** nativo (`"type": "module"` en `package.json`), anotado con **JSDoc** para contratos de tipos (`@typedef`, `@param`, `@returns`), sin compilación ni bundler en Fase 1.
- **Rationale**:
  - El repositorio actual es Vanilla JS sin paso de build ni dependencias externas (Principio II — YAGNI y Principio III — Evolución tecnológica controlada).
  - Los módulos ESM puros funcionan de forma nativa tanto en Node.js (v24.19.0 disponible en el entorno) como en navegadores modernos (`<script type="module">`) y pueden importarse directamente en una futura isla de Astro, Vite o PWA sin reescribir reglas.
  - JSDoc aporta contratos explícitos de tipos numéricos (`number`) y formas de datos (`Carta[]`) sin introducir TypeScript ni un pipeline de transpilación antes de que un ADR lo justifique.
- **Alternatives considered**:
  - **TypeScript + Vite/tsc**: Mayor seguridad de tipos en tiempo de compilación, pero introduce dependencias, configuración de compilador y paso de build que violan la simplicidad de Fase 1 (Principio III exige ADR previo para cambio de stack).
  - **CommonJS (`require`)**: Incompatible de forma nativa con navegadores y con futuras islas de Astro/PWA sin bundler.

## 2. Runner de Pruebas Unitarias

- **Decision**: **`node:test`** + **`node:assert/strict`** nativos de Node.js (ejecutado con `node --test`).
- **Rationale**:
  - El entorno dispone de Node.js `v24.19.0`, que incluye `node:test` y `node:assert/strict` estables y sin dependencias externas (`0` paquetes en `node_modules`).
  - Soporta ESM nativo, ejecución rápida en milisegundos, `describe`/`it`/`test`, filtrado y reporte estándar TAP/spec.
  - Cumple directamente con el Principio V ("Priorizar runners livianos compatibles con el stack vigente sin forzar cambios no justificados") y Principio II (YAGNI).
- **Alternatives considered**:
  - **Vitest**: Excelente ergonomía, pero requiere instalar Vite y decenas de dependencias transitivas innecesarias en Fase 1.
  - **Jest**: Requiere configuración adicional para ESM nativo y pesa significativamente más en dependencias.

## 3. Estrategia de Inmutabilidad y Tipos Numéricos Estrictos

- **Decision**: Congelamiento superficial/profundo (`Object.freeze`) sobre la baraja maestra y los objetos `Carta` y estados del anotador; validaciones explícitas con `Number.isInteger()` y comparaciones estrictas (`===`, `<`, `>`), sin coerciones implícitas.
- **Rationale**:
  - Corrige de raíz los defectos detectados en la auditoría baseline: en `app/main.js`, leer `dataset.peso` convertía `0` en `"0"`, rompiendo la comparación `peso === 0` para los cuatros; y en `app/pages/cartasElegidas.js`, `cartas.sort(...)` mutaba la mano original al calcular envido.
  - En el cálculo de envido y en la consulta "a qué mata", todas las ordenaciones y filtrados operan sobre copias (`[...mano]`), garantizando 0 mutaciones sobre el arreglo y los objetos recibidos.
- **Alternatives considered**:
  - **Librerías de inmutabilidad (Immer / Immutable.js)**: Sobredimensionadas para colecciones de 3 a 40 elementos; añaden dependencias externas innecesarias.

## 4. Contrato Agnóstico de Entrada (`Carta[]`) y Validación Segura de Persistencia

- **Decision**:
  - Definir un contrato de entrada único `CartaInput` / `Carta[]` que acepta 3 cartas identificadas al menos por `{ numero, palo }` (con `numero` entero estricto y `palo` en el conjunto cerrado) y las normaliza contra la baraja SSOT de 40 cartas, devolviendo instancias canónicas congeladas con `peso` y `envido` numéricos.
  - Aislar la serialización/deserialización y validación en `src/domain/storage.js` recibiendo cualquier proveedor de almacenamiento compatible con la interfaz `{ getItem, setItem, removeItem }` (por defecto inyectado por el adaptador de UI usando `sessionStorage` en baseline, o un mock en memoria en tests), sin referenciar `window` ni `sessionStorage` directamente dentro del dominio puro.
  - Validar JSON, esquema, tipos estrictos y rangos; rechazar cualquier clave/valor inesperado o cadenas con caracteres potencialmente peligrosos en campos de texto (por ejemplo nombres de equipos), garantizando degradación segura a estado inicial válido.
- **Rationale**:
  - Permite conectar tanto el selector manual actual como un futuro adaptador de escáner/OCR con fallback manual usando exactamente la misma función `evaluarMano(cartas)`.
  - Cumple con el Principio VI (prevención de XSS y validación segura de persistencia; `sessionStorage` en baseline, sin `localStorage` hasta que exista spec + ADR).
- **Alternatives considered**:
  - **Leer `sessionStorage` directamente en los módulos de dominio**: Acoplaría el dominio al navegador y rompería el Principio III.
  - **Guardar en `localStorage` desde Fase 1**: Prohibido por la Constitución sin especificación y ADR específicos que lo aprueben.

## 5. Registro de Decisiones Técnicas (ADR)

- **Decision**: Documentar la elección de módulos ESM puros en `src/domain/` y `node:test` como test runner en `docs/decisions/0001-dominio-puro-esm-y-node-test.md` durante la fase de implementación, sin modificar ningún archivo en `docs/baseline/`.
- **Rationale**: Cumple con los Principios VII y VIII de la Constitución.
