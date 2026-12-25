# Feature Specification: Interfaz de Mesa y Adaptadores de POVtruco (Fase 2)

**Feature Branch**: `002-ui-y-adaptadores`

**Created**: 2026-12-25

**Status**: Draft

**Input**: User description: "Usá para crear specs/002-ui-y-adaptadores/spec.md respetando .specify/memory/constitution.md (Principios I–VIII) y sin modificar docs/baseline/: Conectar src/domain/index.js a la UI: selector manual de 3 cartas distintas (jerarquía 0-13, envido sin Flor, 'empata' explícito en 'a qué mata') y anotador 0-30 (malas 0-15, buenas 16-30, undo, no-ops en topes). Usar storage.js con validación defensiva y renderizado seguro (sin innerHTML de entradas/storage). Resolver la arquitectura de shell con el ADR docs/decisions/0002-astro-isla-vs-spa.md (Astro como portal + isla única de mesa vs. SPA/PWA). Dejar escáner por cámara/OCR para 003-escaner-cartas."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Selección manual de mano y consulta inmediata de evaluación (Priority: P1)

Como jugador de Truco argentino en una partida real, quiero seleccionar manualmente 3 cartas distintas de la baraja española de 40 cartas desde una interfaz ágil y pensada primero para móvil, para ver de inmediato la jerarquía individual de cada carta (niveles 0 a 13), el puntaje exacto de envido (sin Flor) y el detalle de a qué cartas mata, con cuáles empata y ante cuáles pierde cada carta.

**Why this priority**: Es el flujo principal de asistencia en la mesa. Conectar la interfaz directamente al núcleo puro de dominio garantiza que el jugador reciba respuestas exactas y consistentes sin lógica duplicada ni errores históricos de la versión inicial.

**Independent Test**: Puede probarse de forma independiente cargando la interfaz, eligiendo distintas combinaciones de 3 cartas de la baraja de 40 cartas (incluyendo los cuatro `4`, el `1` de espada, figuras y cartas del mismo palo), intentando seleccionar una carta repetida o avanzar con menos de 3 cartas, y verificando que los resultados mostrados coincidan exactamente con las reglas oficiales de jerarquía, envido sin Flor y "a qué mata" con `empata` explícito.

**Acceptance Scenarios**:

1. **Given** un jugador abre la pantalla de selección de mano en móvil o escritorio, **When** selecciona 3 cartas distintas de la baraja española oficial (palos oro, copa, espada y basto; números 1 a 7 y 10 a 12), **Then** la interfaz confirma la mano completa, impide agregar una cuarta carta o duplicar una carta ya elegida y muestra de inmediato la evaluación completa provista por el núcleo de dominio.
2. **Given** una mano válida de 3 cartas cargada en la interfaz (por ejemplo `7` de oro, `5` de oro y `1` de espada, o 3 cartas del mismo palo incluyendo figuras), **When** el jugador visualiza el resumen de la mano, **Then** la interfaz muestra la jerarquía oficial (`0` a `13`) de cada carta con indicadores legibles que no dependan solo del color y el puntaje exacto de envido sin reportar ni calcular Flor.
3. **Given** una mano evaluada en pantalla, **When** el jugador consulta "a qué mata" sobre cualquiera de sus 3 cartas (por ejemplo un `4` con peso `0` o el `1` de espada con peso `13`), **Then** la interfaz presenta de forma separada y explícita las cartas a las que **mata**, las cartas con las que **empata** y las cartas ante las que **pierde** dentro de las 39 cartas restantes de la baraja.
4. **Given** el jugador intenta iniciar la evaluación con menos de 3 cartas o navega directamente a la vista de evaluación sin una mano válida cargada, **When** la interfaz procesa la acción o la carga inicial, **Then** muestra un estado vacío claro y ofrece un retorno accesible al selector manual sin errores ni pantallas rotas.

---

### User Story 2 - Anotador interactivo de 0 a 30 con malas, buenas y deshacer (Priority: P2)

Como jugador que lleva el tanteo de la mesa, quiero sumar y restar puntos para "Nosotros" y "Ellos" entre 0 y 30 desde la misma aplicación, viendo claramente si cada equipo está en malas (0 a 15) o buenas (16 a 30) y pudiendo deshacer toques accidentales o reiniciar la partida, sin riesgo de puntajes negativos ni desbordes.

**Why this priority**: El anotador acompaña toda la partida y requiere respuesta instantánea, feedback claro independiente del color y tolerancia total a errores táctiles en dispositivos móviles.

**Independent Test**: Puede verificarse de manera independiente operando el anotador en pantalla: sumando y restando en los límites `0`, `15`, `16` y `30`, comprobando que las acciones fuera de rango no producen cambios ni registros inválidos, deshaciendo paso a paso hasta el inicio y reiniciando el marcador.

**Acceptance Scenarios**:

1. **Given** el anotador iniciado en `0` puntos para ambos equipos, **When** el jugador suma puntos a un equipo hasta cruzar de `15` a `16` y luego hasta `30`, **Then** la interfaz actualiza el puntaje exacto, comunica de forma textual y visual (no solo por color) el cambio de **malas** (`0`–`15`) a **buenas** (`16`–`30`), y señala explícitamente la victoria al llegar a `30`.
2. **Given** un equipo se encuentra en `0` puntos o en `30` puntos, **When** el jugador intenta restar desde `0` o sumar desde `30`, **Then** la operación se comporta como no-op seguro (el puntaje permanece en `0` o `30`, no se genera un paso espurio en el historial de deshacer y no se disparan errores ni efectos inconsistentes).
3. **Given** el jugador realizó una o más modificaciones válidas en el marcador, **When** pulsa **Deshacer**, **Then** el marcador vuelve exactamente al estado inmediatamente anterior (incluyendo el regreso de `buenas` a `malas` si retrocede de `16` a `15`); cuando el historial está vacío, la acción de deshacer queda deshabilitada o actúa como no-op sin errores.
4. **Given** una partida en curso o finalizada en `30`, **When** el jugador ejecuta **Reiniciar**, **Then** ambos equipos vuelven a `0` en zona **malas** con el historial limpio para comenzar una nueva partida.

---

### User Story 3 - Persistencia defensiva, renderizado seguro y continuidad entre vistas (Priority: P3)

Como jugador que alterna entre consultar su mano, revisar el anotador o recargar la página durante una partida, quiero que mi mano y mi marcador se conserven dentro de la sesión de forma confiable y segura, recuperándose limpiamente ante datos dañados y sin exponer mi navegador a contenido malicioso.

**Why this priority**: Elimina vulnerabilidades de inyección (XSS) y fallos por corrupción de almacenamiento identificados en la auditoría baseline, y protege la estabilidad real de la sesión en el navegador.

**Independent Test**: Puede probarse recargando la aplicación con una mano y un marcador activos, inyectando manualmente datos corruptos, incompletos, fuera de rango o con etiquetas HTML/script en el almacenamiento del navegador y comprobando que la aplicación degrada a un estado inicial válido y renderiza todo texto de forma segura sin ejecutar código.

**Acceptance Scenarios**:

1. **Given** una mano válida de 3 cartas y un marcador activo en la sesión actual, **When** el jugador alterna entre el selector/evaluación y el anotador o recarga la página, **Then** la interfaz restaura el estado validado desde el almacenamiento de sesión manteniendo exactitud de cartas, puntajes, zonas e historial de deshacer.
2. **Given** el almacenamiento del navegador contiene JSON truncado, cartas inexistentes (por ejemplo un `8` de oro), cartas duplicadas, puntajes negativos o mayores a `30`, o tipos inválidos, **When** la aplicación inicializa o lee el estado guardado, **Then** el adaptador de persistencia descarta los datos inválidos y restaura un estado inicial seguro (mano vacía y/o marcador en `0`–`0`) sin lanzar excepciones visibles ni bloquear la interfaz.
3. **Given** entradas externas o valores alterados en almacenamiento contienen caracteres de marcado o intentos de inyección de código, **When** la interfaz renderiza etiquetas, nombres de cartas, resultados o mensajes, **Then** ningún dato proveniente de entradas de usuario o almacenamiento se interpreta como marcado ejecutable y la aplicación muestra únicamente texto plano seguro.

---

### User Story 4 - Experiencia mobile-first accesible y definición documentada de la arquitectura de shell (Priority: P4)

Como jugador en teléfono o escritorio y como equipo responsable de la evolución de POVtruco hacia futuras fases (incluyendo el futuro escáner por cámara), quiero una interfaz accesible, utilizable sin bloqueos de zoom y respaldada por una decisión arquitectónica documentada sobre el contenedor de la aplicación (portal con isla única de mesa frente a aplicación de página única/PWA), para que la app sea cómoda hoy y extensible mañana sin reescribir las reglas.

**Why this priority**: Asegura cumplimiento constitucional de usabilidad móvil, accesibilidad y evolución tecnológica controlada (Principios III, IV y VIII), preparando el terreno para la Fase 3 (`003-escaner-cartas`) sin sobreingeniería prematura.

**Independent Test**: Puede verificarse inspeccionando la aplicación en viewport móvil y de escritorio (comprobando ausencia de solapamientos, zoom habilitado, atributos de accesibilidad, contraste y navegación coherente) y verificando la existencia y completitud del registro de decisión arquitectónica `docs/decisions/0002-astro-isla-vs-spa.md` antes de implementar el shell.

**Acceptance Scenarios**:

1. **Given** un usuario accede desde un dispositivo móvil o desde escritorio, **When** recorre el selector de cartas, la evaluación de mano y el anotador, **Then** todos los controles son semánticos, legibles sobre el tema visual, accesibles por teclado/táctil sin solapamientos y permiten hacer zoom libremente en el navegador.
2. **Given** la necesidad de elegir el contenedor de interfaz de POVtruco para esta fase y las siguientes, **When** se planifica la solución antes de escribir el shell de UI, **Then** existe un ADR formal en `docs/decisions/0002-astro-isla-vs-spa.md` que compara explícitamente la opción de portal estático con isla interactiva única de mesa frente a una SPA/PWA, justifica la decisión elegida según los principios constitucionales y documenta sus consecuencias para la Fase 3 (`003-escaner-cartas`).

---

### Edge Cases

- **Acceso directo a vista de evaluación sin mano seleccionada**: Si el usuario navega directamente a la vista o sección de evaluación sin tener 3 cartas válidas en estado ni en almacenamiento de sesión, la interfaz debe mostrar un estado vacío claro con acceso directo al selector manual, sin fallar.
- **Intento de selección duplicada o excedida**: Pulsar nuevamente una carta ya elegida debe permitir deseleccionarla o mantener la unicidad sin duplicarla; intentar seleccionar una cuarta carta mientras ya hay 3 elegidas debe ignorarse o informar claramente que la mano ya está completa.
- **Consulta de "a qué mata" en extremos de jerarquía**: Al consultar un `4` (peso `0`), la sección **mata** debe mostrarse explícitamente vacía (`0` cartas) mientras **empata** lista los otros tres `4`; al consultar el `1` de espada (peso `13`), **mata** debe abarcar las 39 cartas restantes y tanto **empata** como **pierde** deben mostrarse vacías (`0` cartas).
- **Límites exactos del anotador y ráfagas de clics**: Presionar reiteradamente `-` en `0` o `+` en `30`, o presionar rápidamente `+`/`-`/`Deshacer`, debe preservar la consistencia del marcador sin producir puntajes fuera de `0`–`30`, sin desincronizar la etiqueta `malas`/`buenas` y sin bloquear la interfaz por reproducción de audio fallida o superpuesta.
- **Almacenamiento bloqueado o no disponible**: En navegación privada o navegadores que rechazan escritura/lectura de almacenamiento web, la aplicación debe seguir operando normalmente en memoria durante la sesión sin mostrar errores fatales.
- **Integración futura de entradas alternativas**: El adaptador de entrada de mano de la interfaz debe entregar siempre una colección estructurada de 3 cartas válidas al núcleo de dominio, permitiendo enchufar el futuro escáner de cámara en `003-escaner-cartas` con respaldo manual sin modificar la vista de evaluación ni las reglas.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: La interfaz de usuario DEBE consumir exclusivamente el núcleo puro de dominio publicado en la Fase 1 (`src/domain/index.js`) como fuente única de verdad para baraja de 40 cartas, validación de mano, jerarquía (`0`–`13`), envido (sin Flor), consulta "a qué mata" y anotador (`0`–`30`), sin duplicar reglas de juego en la capa de presentación.
- **FR-002**: La interfaz DEBE proveer un selector manual que permita elegir exactamente 3 cartas distintas de la baraja española oficial (4 palos y números `1`–`7`, `10`–`12`), impidiendo selecciones duplicadas, permitiendo deseleccionar o cambiar cartas antes de confirmar y mostrando claramente el progreso de selección (`0/3` a `3/3`).
- **FR-003**: Una vez conformada una mano válida de 3 cartas, la interfaz DEBE mostrar de inmediato: (a) cada carta seleccionada con su nivel de jerarquía oficial (`0` a `13`) y descripción comprensible, (b) el puntaje exacto de envido sin Flor, y (c) la consulta "a qué mata" por carta diferenciando explícitamente **mata**, **empata** y **pierde**.
- **FR-004**: La interfaz DEBE incluir un anotador interactivo de 0 a 30 puntos para dos equipos ("Nosotros" y "Ellos") que muestre puntaje numérico, zona actual (**malas** `0`–`15`, **buenas** `16`–`30`) e indicador de victoria al alcanzar `30`.
- **FR-005**: El anotador de la interfaz DEBE soportar sumar, restar, **deshacer** (undo paso a paso) y **reiniciar**, aplicando comportamiento no-op seguro en los topes (`0` y `30`) y ante historial vacío, sin generar puntajes negativos, desbordes ni entradas espurias en el historial.
- **FR-006**: La capa de UI DEBE mantener el estado de la mano y del anotador en estructuras explícitas en memoria sincronizadas con el núcleo de dominio, prohibiendo inferir o reconstruir el estado desde el contenido renderizado del documento o atributos de presentación.
- **FR-007**: Toda lectura y escritura de estado persistido en el navegador DEBE pasar por el módulo de persistencia validada (`src/domain/storage.js`), validando estructura, tipos numéricos estrictos y rangos, y degradando de forma segura a un estado inicial válido ante datos ausentes, corruptos o inaccesibles.
- **FR-008**: Todo renderizado de información en la interfaz DEBE ser seguro frente a inyección de contenido (XSS): queda prohibido inyectar datos provenientes de entradas de usuario o de almacenamiento web mediante inserción de HTML sin escapar (`innerHTML` u equivalentes inseguros), debiendo emplearse texto plano y construcción segura de nodos.
- **FR-009**: La interfaz DEBE cumplir los requisitos mobile-first y de accesibilidad básica: idioma declarado en español (`lang="es"`), diseño adaptable en móvil y escritorio sin solapamientos, zoom del navegador siempre habilitado (prohibido bloquear la escala del viewport), controles semánticos, texto alternativo (`alt`) descriptivo en imágenes informativas, contraste legible y comunicación de estados (malas/buenas, fuerza de carta y resultados `mata`/`empata`/`pierde`) independiente del color.
- **FR-010**: Si la interfaz ofrece retroalimentación sonora (por ejemplo en el anotador), DEBE manejar de forma segura los rechazos de reproducción automática del navegador, evitar disparos superpuestos y no disparar efectos sonoros en operaciones no-op en los topes.
- **FR-011**: La navegación entre las vistas o secciones de la aplicación (inicio/selector manual, evaluación de mano y anotador) DEBE ser coherente, ofrecer retorno accesible y manejar de forma segura accesos directos o estados vacíos.
- **FR-012**: La arquitectura del shell de la aplicación DEBE resolverse y documentarse formalmente en el ADR `docs/decisions/0002-astro-isla-vs-spa.md` —evaluando explícitamente el enfoque de portal con isla interactiva única de mesa frente a una SPA/PWA— antes de implementar la capa de shell, dejando documentado cómo se acoplará el futuro adaptador de escáner en `003-escaner-cartas`.
- **FR-013**: La integración entre la UI y el núcleo de dominio DEBE estructurarse mediante adaptadores desacoplados (entrada de mano, persistencia y presentación) de modo que el selector manual sea intercambiable o complementable en la Fase 3 (`003-escaner-cartas`) por un escáner por cámara/OCR con respaldo manual sin alterar las reglas ni la vista de evaluación.
- **FR-014**: Ningún cambio derivado de esta especificación DEBE modificar archivos dentro de `docs/baseline/`, preservando intacto el estado de auditoría histórica.
- **FR-015**: Toda nueva lógica de adaptadores (manejo de estado de UI, validación de persistencia en navegador y formateo seguro para presentación) DEBE contar con pruebas automatizadas verificables y complementarse con verificación visual real en navegador en resoluciones móviles y de escritorio.

### Key Entities *(include if feature involves data)*

- **Estado de Mesa (UI)**: Estado explícito en memoria que coordina la mano en selección o evaluada (hasta 3 cartas distintas), la carta actualmente inspeccionada en "a qué mata" y el estado del anotador.
- **Adaptador de Entrada de Mano**: Punto de integración desacoplado que produce una mano válida de 3 cartas hacia el núcleo de dominio; en esta fase se implementa mediante el selector manual de cartas, dejando preparada la misma interfaz para el futuro adaptador de escáner (`003-escaner-cartas`).
- **Adaptador de Persistencia de Sesión**: Capa que conecta el almacenamiento web del navegador con `src/domain/storage.js` para guardar y restaurar la mano y el anotador con validación defensiva y degradación segura.
- **Vista de Evaluación y Anotador**: Representación accesible y libre de XSS que presenta la jerarquía (`0`–`13`), el envido sin Flor, las particiones `mata`/`empata`/`pierde` y el marcador `0`–`30` (`malas`/`buenas`, `deshacer`, `reiniciar`).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un jugador puede seleccionar manualmente 3 cartas distintas y visualizar su jerarquía (`0`–`13`), envido exacto (sin Flor) y consulta "a qué mata" (incluyendo `empata` explícito) en menos de 15 segundos desde un dispositivo móvil, con 100% de coincidencia frente a las reglas oficiales del núcleo de dominio.
- **SC-002**: El 100% de las interacciones del anotador en pantalla (suma, resta, transición `15`→`16` y `16`→`15`, topes `0` y `30` como no-ops, deshacer paso a paso y reinicio) producen resultados exactos y reflejan textualmente la zona (`malas`/`buenas`) y el estado ganador sin depender únicamente del color.
- **SC-003**: El 100% de los escenarios de prueba con almacenamiento ausente, bloqueado, corrupto, fuera de rango o con intentos de inyección HTML/script se resuelven sin errores no controlados y con 0 ejecuciones de contenido no autorizado.
- **SC-004**: El 100% de las vistas y flujos principales pasan verificación visual real en navegador tanto en resolución móvil (375×667 o equivalente) como en escritorio (1280×800 o equivalente), sin solapamientos, con zoom habilitado, idioma español declarado y controles accesibles.
- **SC-005**: El ADR `docs/decisions/0002-astro-isla-vs-spa.md` queda redactado y aprobado con comparación explícita entre portal + isla única de mesa y SPA/PWA antes de implementar el shell de interfaz, y 0 archivos de `docs/baseline/` resultan modificados.
- **SC-006**: El 100% de las pruebas automatizadas existentes del núcleo de dominio y las nuevas pruebas de adaptadores se ejecutan en verde antes de dar por cerrada la fase.

## Assumptions

- **Persistencia predeterminada**: Salvo que el ADR `docs/decisions/0002-astro-isla-vs-spa.md` apruebe explícitamente persistencia prolongada (`localStorage`) con su justificación constitucional, la persistencia por defecto de la aplicación continúa usando almacenamiento de sesión (`sessionStorage`) a través de `src/domain/storage.js`.
- **Ejecución local y privacidad**: La aplicación opera completamente en el navegador del usuario sin backend, cuentas, telemetría ni envío de partidas a terceros (Principio VI).
- **Alcance de la Fase 2 frente a fases posteriores**:
  - **En alcance**: conexión de `src/domain/index.js` a la UI, selector manual de 3 cartas distintas, evaluación (jerarquía `0`–`13`, envido sin Flor, "a qué mata" con `empata` explícito), anotador `0`–`30` (`malas`/`buenas`, `undo`, no-ops en topes), persistencia defensiva con `storage.js`, renderizado seguro anti-XSS, accesibilidad mobile-first y ADR `docs/decisions/0002-astro-isla-vs-spa.md`.
  - **Fuera de alcance explícito**:
    - Escáner de cartas por cámara, visión artificial u OCR (reservado para `003-escaner-cartas`).
    - Detección, aviso o cálculo de **Flor**.
    - Modalidad de anotador a **15 puntos**.
    - Exclusión de las otras cartas propias de la mano en la consulta "a qué mata".
    - Estrategia o asistente de cantos (Truco, Retruco, Vale Cuatro, Envido cantado).
    - Modificación de cualquier archivo dentro de `docs/baseline/`.
- **Dependencia de Fase 1**: Se asume disponible y en verde el núcleo puro de dominio (`src/domain/index.js` y `src/domain/storage.js`) entregado en `001-dominio-puro-anotador`.
