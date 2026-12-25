# Phase 0 Research: Interfaz de Mesa y Adaptadores de POVtruco (Fase 2)

**Feature**: `002-ui-y-adaptadores`  
**Date**: 2026-12-25  
**Spec**: [spec.md](spec.md)  
**ADR asociado**: [docs/decisions/0002-astro-isla-vs-spa.md](../../docs/decisions/0002-astro-isla-vs-spa.md)

## 1. Arquitectura de Shell UI (Astro vs. SPA/PWA)

- **Decision**: Adoptar una SPA cliente ligera en HTML5 + CSS3 + ES Modules nativos montada mediante un único punto de entrada `mountMesaApp(root, deps)`, manteniendo `sessionStorage` como almacenamiento de sesión por defecto y dejando Astro (portal + isla única) y PWA/`localStorage` como rutas de evolución reversibles.
- **Rationale**: En la Fase 2 todo el alcance es interactivo de mesa (selector manual, evaluación de mano y anotador) sin páginas editoriales/guías que justifiquen un generador estático. Esta opción cumple estrictamente YAGNI (Principio II), mantiene cero dependencias de runtime/build, elimina los CDNs sin SRI del baseline y garantiza continuidad inmediata de estado entre vistas. Al encapsular la mesa en `mountMesaApp`, el paso futuro a isla única de Astro no requiere reescribir dominio, adaptadores ni vistas.
- **Alternatives considered**:
  - *Astro (portal + isla única de mesa)*: Excelente para guías SEO futuras, pero introduce Astro/Vite/`node_modules` prematuramente en Fase 2. Documentado como ruta de reversión en ADR 0002.
  - *MPA multi-página tradicional*: Penaliza la fluidez móvil con recargas entre vistas, duplica marcado y dificulta integrar el futuro flujo de cámara con fallback manual en `003-escaner-cartas`.

## 2. Conexión Completa de `src/domain/index.js` (34 Exportaciones)

- **Decision**: Interponer una capa explícita de adaptadores en `src/adapters/` que importe exclusivamente desde `src/domain/index.js` (SSOT) y exponga operaciones de estado de mesa, persistencia defensiva y formateo seguro para `src/ui/`.
- **Rationale**: Evita que los componentes de DOM dupliquen reglas de Truco, mantiene tipos numéricos estrictos (`number`) sin leer valores de `dataset.*` ni `innerHTML`, y permite probar toda la integración UI↔Dominio en Node.js con `node:test` sin depender de un navegador completo.
- **Alternatives considered**:
  - *Llamar al dominio directamente desde listeners DOM monolíticos*: Mezcla reglas de coordinación, persistencia y manipulación DOM, dificultando las pruebas unitarias obligatorias (FR-015) y el desacoplamiento para Fase 3.

## 3. Estilos Mobile-First, Accesibilidad y Eliminación de CDNs Externos

- **Decision**: Reemplazar Tailwind Play CDN, SweetAlert2 y Toastify externos por una hoja de estilos propia en `app/style.css` (CSS3 moderno con custom properties, Flexbox/Grid, contraste WCAG AA sobre tema oscuro de mesa, soporte táctil mínimo de `44×44px`, estados comunicados con texto + íconos/etiquetas además de color) y notificaciones/diálogos accesibles nativos (`aria-live="polite"`, confirmaciones semánticas).
- **Rationale**: Resuelve de raíz los hallazgos de `docs/baseline/TECHNICAL_AUDIT.md` (CDNs sin SRI, `user-scalable=no`, `lang="en"` en el anotador, falta de `alt` en fósforos y dependencias externas innecesarias) cumpliendo los Principios IV y VI.
- **Alternatives considered**:
  - *Mantener CDNs con SRI fijo*: Sigue introduciendo dependencia de red externa en partidas móviles con mala conectividad y código no necesario para tres vistas acotadas.
  - *Instalar Tailwind CLI / PostCSS*: Introduce build toolchain y `node_modules` que contradicen la decisión de cero dependencias de Fase 2.

## 4. Renderizado Seguro Anti-XSS

- **Decision**: Prohibir el uso de `innerHTML`, `outerHTML`, `insertAdjacentHTML` y `document.write` para cualquier contenido derivado de entradas de usuario o almacenamiento web. Construir la UI exclusivamente con `document.createElement`, `textContent`, `setAttribute` sobre atributos seguros y helpers declarativos (`src/ui/dom.js`), complementados por `sanitizarTextoSeguro` de `src/domain/storage.js` para cualquier etiqueta o mensaje externo.
- **Rationale**: Garantiza por construcción la imposibilidad de ejecutar payloads HTML/script provenientes de almacenamiento manipulado o entradas externas (FR-008, SC-003, Principio VI).
- **Alternatives considered**:
  - *Usar `innerHTML` con librería de sanitización externa (ej. DOMPurify)*: Añade una dependencia innecesaria y es más propenso a errores humanos que el uso sistemático de `textContent` y nodos DOM.

## 5. Persistencia Defensiva y Degradación Segura

- **Decision**: Implementar `src/adapters/session-storage-adapter.js` como adaptador fino sobre `sessionStorage` (inyectable para tests) que delega toda serialización, validación y fallback a `cargarDesdeStorage`, `guardarEnStorage`, `serializarMano`, `deserializarMano`, `serializarAnotador` y `deserializarAnotador` de `src/domain/index.js`, usando claves namespaced (`povtruco:v1:mano` y `povtruco:v1:anotador`) y soporte seguro cuando `window.sessionStorage` lanza `SecurityError` o `QuotaExceededError`.
- **Rationale**: Cumple FR-007, SC-003 y el supuesto de persistencia de sesión de la spec. Si el almacenamiento está corrupto, truncado, fuera de rango o bloqueado en navegación privada, la aplicación degrada a mano vacía (`[]`) y anotador en `0`–`0` sin excepciones visibles y sigue operando en memoria.
- **Alternatives considered**:
  - *Usar `localStorage` directamente*: Fuera de alcance en Fase 2 salvo spec + ADR propios (Principios VI y VIII). El diseño inyectable permite cambiar el backend en el futuro sin modificar el adaptador ni el dominio.

## 6. Retroalimentación Sonora Defensiva y Recursos Visuales de Fósforos

- **Decision**: Encapsular la reproducción de los sonidos existentes en `app/sounds/` en un `AudioController` defensivo (`src/adapters/audio-controller.js`) que: (a) solo reproduce sonido cuando la operación del dominio produce un cambio efectivo de estado (nunca en no-ops en `0`, `30` o undo vacío), (b) detiene/reinicia el audio previo antes de reproducir para evitar disparos superpuestos en ráfagas de clics, (c) captura rechazos de `audio.play()` (políticas de autoplay) sin errores no controlados, y (d) ofrece opción de silenciar. Los fósforos existentes (`app/img/fosforo0.png` a `fosforo5.png`) se reutilizan con cálculo puro de grupos de 5 y atributos `alt` descriptivos generados según el puntaje real.
- **Rationale**: Cumple FR-010 y Principio IV aprovechando los activos gráficos y sonoros ya presentes en el repositorio sin romper accesibilidad ni estabilidad.
- **Alternatives considered**:
  - *Eliminar completamente audio y fósforos*: Se pierde una parte reconocible de la experiencia de mesa del anotador de Truco que ya cuenta con assets locales livianos.

## 7. Estrategia de Testing y Verificación Visual

- **Decision**:
  1. Mantener `node:test` + `node:assert/strict` (`npm test`) agregando pruebas unitarias e integración para toda la capa `src/adapters/` y helpers de renderizado seguro (verificando no-XSS, degradación ante storage corrupto/bloqueado, no-ops en `0`/`30`, flujo completo de selector/evaluación/anotador y contrato de extensión de escáner).
  2. Proveer un script estático local mínimo basado en `node:http` (`scripts/dev-server.mjs` sin dependencias externas) para servir el repositorio por HTTP y ejecutar la verificación visual real en navegador en móvil (`375×667`) y escritorio (`1280×800`).
- **Rationale**: Satisface FR-015, SC-004 y SC-006 con cero dependencias externas y reproducibilidad total en el entorno local.
- **Alternatives considered**:
  - *Agregar Playwright/Vitest en Fase 2*: Introduce decenas de megabytes de dependencias para una verificación que puede ejecutarse con `node:test` + verificación visual real en navegador.
