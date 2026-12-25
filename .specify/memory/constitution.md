# Constitución de POVtruco

## Principios Fundamentales

### I. Exactitud de las Reglas del Truco Argentino (NO NEGOCIABLE)

Toda lógica de juego implementada en POVtruco DEBE respetar con precisión las reglas del truco argentino y producir resultados deterministas y verificables:

- **Baraja española de 40 cartas**: El mazo DEBE contener exactamente 40 cartas (palos `oro`, `copa`, `espada`, `basto`; números `1` a `7` y `10` a `12`), excluyendo 8, 9 y comodines. Una mano válida DEBE constar exactamente de 3 cartas distintas.
- **Jerarquía oficial de 14 niveles**: El orden de fuerza de las cartas (desde el 1 de espada hasta el 4) DEBE representarse con tipos numéricos consistentes y sin coerciones implícitas que alteren comparaciones.
- **Cálculo exacto del Envido**: Las cartas `1` a `7` valen su valor nominal y las figuras (`10`, `11`, `12`) valen `0`. Con 2 cartas del mismo palo el envido es `valor1 + valor2 + 20`; con 3 cartas del mismo palo DEBEN sumarse las 2 de mayor valor de envido `+ 20`; con 3 cartas de palos distintos el tanteo es la carta de mayor valor nominal (`0` a `7`). El cálculo NO DEBE mutar el orden ni los datos de la mano original del jugador.
- **Señas y dichos tradicionales**: El catálogo de señas y comunicación DEBE estar libre de claves duplicadas o contradictorias y alineado con convenciones claras para jugadores principiantes.
- **Reglas del Anotador**: El tanteador DEBE respetar los límites de la modalidad activa (actualmente 0 a 30 puntos, divididos en malas `0–15` y buenas `16–30`), impidiendo desbordes, puntajes negativos o efectos inconsistentes al alcanzar el tope.
- **Variantes y reglas no aprobadas**: Reglas adicionales no presentes o ambiguas en el estado actual (como detección de **Flor**, exclusión de cartas propias y reporte de **parda** en la consulta "a qué mata", modalidad a **15 puntos** o estrategia de cantos de Truco/Retruco/Vale Cuatro) NO DEBEN asumirse ni implementarse sin una especificación aprobada.

**Justificación**: El propósito central de POVtruco es asistir con confiabilidad a jugadores durante partidas reales; un error en jerarquía, envido o tanteo invalida el valor de la herramienta.

### II. Calidad, Mantenibilidad y Simplicidad del Código

- **Simplicidad primero (YAGNI)**: Resolver necesidades especificadas y verificables sin abstracciones prematuras ni dependencias innecesarias.
- **Fuente única de verdad (SSOT)**: Definir mazo, palos, colores, jerarquía, valores de envido, señas y plantillas reutilizables en un solo lugar.
- **Integridad de tipos e inmutabilidad**: Conservar propiedades numéricas (`numero`, `peso`, `envido`, puntajes) como `number`; no mutar colecciones compartidas en su lugar.
- **Higiene del repositorio**: Evitar código muerto, variables/selectores sin uso, archivos huérfanos, cargas duplicadas de bibliotecas y marcado HTML/CSS inválido.
- **Cohesión**: Funciones con responsabilidad acotada y nombres claros y consistentes.

**Justificación**: Controlar la simplicidad desde la base evita que la deuda técnica escale al evolucionar la app.

### III. Arquitectura y Separación de Responsabilidades

- **Separación dominio / interfaz**: Aislar lógica pura (mazo, evaluación, jerarquía, envido, señas, reglas del anotador) de DOM, clases CSS y alertas visuales.
- **Estado explícito**: Modelar el estado (mano seleccionada, mazo, puntajes) en estructuras en memoria; no inferirlo desde `innerHTML` ni `dataset.*`.
- **Integridad de navegación y rutas**: Mantener rutas coherentes, retorno accesible y manejo seguro ante accesos directos o estado vacío.
- **Evolución tecnológica controlada**: Cualquier cambio de stack (framework, bundler, compilador, backend o escáner) requiere especificación previa y ADR que justifique su beneficio frente a la simplicidad actual.

**Justificación**: Desacoplar la lógica pura habilita pruebas unitarias directas y permite cambiar de interfaz sin reescribir las reglas.

### IV. Experiencia de Usuario y Prioridad Móvil (Mobile-First)

- **Diseño adaptable sin bloqueos**: Funcionar en móvil y escritorio sin solapamientos; prohibido bloquear el zoom (`user-scalable=no`, `maximum-scale=1.0`).
- **Accesibilidad básica obligatoria**: Controles semánticos, `alt` descriptivo en imágenes informativas, `lang="es"` y contraste legible sobre fondos oscuros.
- **Claridad independiente del color**: No comunicar estados (malas/buenas, calidad de carta) solo con color.
- **Retroalimentación audiovisual controlada**: Manejar rechazos de `.play()`, evitar disparos simultáneos y respetar límites de estado.
- **Verificación visual real**: Validar cambios de UI en navegador real en resoluciones móviles y de escritorio.

**Justificación**: En la mesa de truco, una interfaz lenta o con botones bloqueados impide consultar la mano a tiempo.

### V. Testing Obligatorio para Lógica de Juego y Cálculos (NO NEGOCIABLE)

- **Cobertura obligatoria de dominio**: Toda creación, corrección o refactorización de mazo, jerarquía, envido, señas o anotador debe incluir pruebas unitarias automatizadas.
- **Casos borde mínimos**: Cubrir `4` (`peso === 0`), `1` de espada (`peso === 13`), empates, envido (2 del mismo palo, 3 del mismo palo con figuras, 3 palos distintos), no mutación de la mano original, límites `0`, `15`, `16`, `30` y estados vacíos/inválidos.
- **Pruebas de regresión**: Todo bug corregido en reglas o cálculos suma una prueba que lo reproduzca.
- **Compuerta de calidad**: Ningún cambio de lógica de juego se da por cerrado si fallan las pruebas.
- **Herramienta proporcionada al stack**: Priorizar runners livianos compatibles con el stack vigente sin forzar cambios no justificados.

**Justificación**: Sin pruebas automatizadas, las reglas del truco acumulan regresiones silenciosas.

### VI. Seguridad, Privacidad y Tratamiento de Datos

- **Privacidad por diseño**: Ejecución local en el navegador; sin telemetría ni envío de partidas a terceros sin spec y consentimiento explícito.
- **Prevención de XSS**: Prohibido inyectar datos de `sessionStorage`, `localStorage` o entradas de usuario en `innerHTML` sin saneamiento; priorizar `textContent` y nodos seguros.
- **Validación de persistencia local**: Validar existencia, formato JSON y estructura al leer almacenamiento; degradar de forma segura ante datos corruptos.
- **Higiene de dependencias externas**: Fijar versión y SRI en CDNs cuando aplique, o usar copias locales versionadas si una spec lo exige.

**Justificación**: Incluso una app *client-side* es vulnerable si confía en almacenamiento o CDNs sin validación.

### VII. Desarrollo Guiado por Especificaciones (Spec-Driven Development)

- **Especificación antes de código**: Cambios funcionales o de reglas requieren spec en `specs/` con objetivo, escenarios, criterios de aceptación y alcance excluido.
- **Planificación y tareas trazables**: Derivar implementaciones de `plan.md` y `tasks.md` alineados con esta constitución.
- **Preservación de la auditoría baseline**: No modificar `docs/baseline/` para simular trabajo futuro.
- **Incrementos pequeños y verificables**: Dividir cambios en pasos acotados y comprobables.

**Justificación**: Evita ambigüedades en reglas y retrabajo entre producto y código.

### VIII. Documentación y Registro de Decisiones Técnicas

- **ADR**: Documentar decisiones relevantes (módulos, test runner, `localStorage`, CSS, PWA, migración de stack) con contexto, opciones, decisión y consecuencias.
- **Sincronización con la realidad**: Reflejar solo lo implementado en docs vivas y separar explícitamente objetivos futuros.
- **Consistencia documental**: Mantener rutas limpias (normalizar `docs/desicions/` a `docs/decisions/` cuando se autorice).

**Justificación**: Preserva el contexto de decisiones técnicas y evita cambios sin respaldo.

## Estado Actual, Evolución y Restricciones Tecnológicas

- **Baseline actual (v0 — HTML/CSS/JS)**: MPA estática *client-side* en `app/` con HTML5, CSS3 y JS Vanilla; CDNs (Tailwind Play CDN, SweetAlert2 `11.x`, Toastify-js); persistencia acotada a `sessionStorage` para `cartas` y `mazo` (sin `localStorage`, backend, BD, bundler ni tests en el estado inicial). Funciones: selección de 3 cartas, calidad individual, "a qué mata", envido básico, señas/dichos y anotador 0–30. Defectos conocidos en `docs/baseline/TECHNICAL_AUDIT.md`.
- **Evolución futura (requiere spec y ADR)**: corrección de rutas/navegación, reglas completas/validadas, modularización + tests, anotador con persistencia (`localStorage` / modalidades), accesibilidad móvil verificada, evaluación de PWA/offline y eventual migración de stack (por ejemplo a Astro/Vite/TS o escáner con fallback manual).

## Flujo de Trabajo de Desarrollo y Compuertas de Calidad

1. Alineación constitucional (Principios I–VIII).
2. Pruebas unitarias en verde para cambios de dominio.
3. Sin mutaciones accidentales, tipos consistentes, sin XSS ni código muerto.
4. Verificación visual en móvil y escritorio (con zoom habilitado).
5. Actualización de docs/ADRs sin tocar `docs/baseline/`.

## Gobernanza

- Prevalece sobre convenciones informales.
- Enmiendas con motivo documentado, versión (SemVer) y `Last Amended`.
- Revisión de cumplimiento en `/speckit-specify`, `/speckit-plan` y código.
- Decisiones abiertas antes de especificar: Flor, exclusión de cartas propias y parda en "a qué mata", señas/dichos, anotador 15/30 + persistencia, offline/PWA y escáner.

**Version**: 1.0.0 | **Ratified**: 2026-12-25 | **Last Amended**: 2026-12-25