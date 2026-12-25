# ADR 0001: Núcleo Puro de Dominio en ESM Nativo con JSDoc y `node:test`

- **Estado**: Aceptado
- **Fecha**: 2026-12-25
- **Especificación asociada**: `specs/001-dominio-puro-anotador/spec.md`
- **Principios constitucionales**: Principios I, II, III, V, VI, VII y VIII (`.specify/memory/constitution.md`)

## Contexto

En el estado baseline (`app/`), la lógica de reglas del Truco argentino y del anotador se encontraba acoplada al DOM, a `dataset.*` y a scripts de página sin pruebas automatizadas ni separación de responsabilidades. Esa arquitectura provocó defectos verificados en `docs/baseline/TECHNICAL_AUDIT.md`, como coerciones implícitas de tipo (el peso `0` de los cuatros tratado como string `"0"`), mutación de la mano original al ordenar para calcular el envido y ausencia de validación estricta al leer datos de sesión.

Para la Fase 1 (`001-dominio-puro-anotador`) se necesita extraer un núcleo puro de dominio (`src/domain/`) que:

1. Sea completamente independiente del DOM, CSS y cualquier framework.
2. Pueda probarse de forma automatizada y determinista en Node.js.
3. Pueda reutilizarse sin reescritura tanto en la interfaz actual HTML/JS como en futuras islas de Astro, PWA o un futuro adaptador de escáner con fallback manual.
4. Respete YAGNI y la evolución tecnológica controlada (Principios II y III), evitando introducir toolchains o dependencias externas sin justificación previa.

## Opciones Evaluadas

### Formato de módulos y tipado

1. **JavaScript ES2022+ en ESM nativo (`"type": "module"`) + contratos JSDoc (elegida)**
   - **Ventajas**: Cero dependencias y cero paso de compilación; funciona de forma nativa en Node.js (`>= 20`) y en navegadores modernos (`<script type="module">`); importable directamente en futuras islas de Astro o PWA; JSDoc documenta contratos explícitos de tipos numéricos (`number`) y entidades inmutables (`Carta[]`, `EstadoAnotador`).
   - **Desventajas**: Sin verificación estática de tipos en tiempo de compilación (mitigado con validaciones estrictas en tiempo de ejecución usando `Number.isInteger` y pruebas unitarias exhaustivas).

2. **TypeScript + `tsc` / Vite**
   - **Ventajas**: Chequeo estático de tipos en compilación.
   - **Desventajas**: Introduce dependencias externas, configuración de compilador y paso de build que exceden la simplicidad requerida en Fase 1 y adelantan decisiones de stack reservadas a una especificación y ADR posteriores.

3. **CommonJS (`require` / `module.exports`)**
   - **Ventajas**: Compatibilidad histórica en Node.js.
   - **Desventajas**: Incompatible de forma nativa con navegadores modernos y con arquitecturas ESM (Astro/Vite/PWA) sin bundler.

### Runner de pruebas automatizadas

1. **`node:test` + `node:assert/strict` nativos de Node.js (elegida)**
   - **Ventajas**: Incluido en Node.js (`v24.19.0` en el entorno, estable desde Node `>= 20`), cero dependencias en `node_modules`, soporte nativo de ESM, ejecución en milisegundos y suficiente para pruebas unitarias y de contrato de dominio puro.
   - **Desventajas**: Menos ecosistema de plugins/reportes que runners externos (no necesarios en Fase 1).

2. **Vitest**
   - **Ventajas**: Excelente DX y watching.
   - **Desventajas**: Arranca sobre Vite e instala decenas de dependencias transitivas innecesarias para módulos JS puros.

3. **Jest**
   - **Ventajas**: Amplia adopción.
   - **Desventajas**: Requiere configuración adicional para ESM nativo y añade un árbol pesado de dependencias.

## Decisión

Se adopta:

1. **Módulos ESM nativos en `src/domain/`** con `"type": "module"` en `package.json`, cero dependencias externas (runtime y dev) y contratos de tipo documentados mediante **JSDoc**, con inmutabilidad (`Object.freeze`) y validación estricta de tipos numéricos en tiempo de ejecución.
2. **`node:test` y `node:assert/strict`** como suite oficial de pruebas (`npm test` → `node --test`) cubriendo `tests/unit/` y `tests/contract/`.
3. **Aislamiento de persistencia en `src/domain/storage.js`** aceptando un proveedor compatible con Web Storage (`{ getItem, setItem }`) inyectado desde el exterior, manteniendo en Fase 1 la política vigente de `sessionStorage` en la interfaz baseline (sin habilitar `localStorage` hasta que exista especificación y ADR propios).

## Consecuencias

### Positivas
- **Cero dependencias externas**: `npm test` se ejecuta sin `npm install` ni paso de build, en menos de un segundo.
- **Portabilidad directa**: El núcleo de `src/domain/` puede consumirse sin cambios desde HTML/JS nativo, Node.js, futuras islas de Astro o una PWA.
- **Trazabilidad y seguridad**: Toda validación de baraja de 40 cartas, jerarquía `0`–`13`, envido inmutable sin Flor, anotador `0`–`30` con `deshacer`, contrato agnóstico `Carta[]` y sanitización anti-XSS queda cubierta por pruebas deterministas.

### Compromisos y Revisión Futura
- Si en fases posteriores se aprueba migrar la UI a Astro/TypeScript o agregar pruebas E2E de navegador, se podrá sumar un compilador/runner adicional mediante un nuevo ADR sin reescribir las reglas puras ni invalidar las pruebas de dominio existentes.
- La persistencia en `localStorage`, la modalidad a 15 puntos, Flor y el escáner por cámara/OCR permanecen explícitamente fuera de alcance hasta contar con sus respectivas especificaciones y ADRs.
