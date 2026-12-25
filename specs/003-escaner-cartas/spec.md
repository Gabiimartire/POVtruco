# Feature Specification: Escáner de Cartas por Cámara/OCR como Adaptador de Entrada (Fase 3)

**Feature Branch**: `003-escaner-cartas`

**Created**: 2026-12-25

**Status**: Draft

**Input**: User description: "Usá /speckit-specify para crear specs/003-escaner-cartas/spec.md respetando .specify/memory/constitution.md (Principios I–VIII) y sin modificar docs/baseline/ ni src/domain/:
- Integrar captura por cámara/OCR como adaptador de entrada que produce CartaInput[] validada contra la baraja SSOT de 40 cartas.
- Incluir confirmación explícita de lectura (por confianza baja o ambigüedad) y fallback manual en un toque hacia el selector existente.
- Respetar el flujo sin innerHTML inseguro, sin dependencias pesadas en el núcleo y con tests unitarios/de contrato en node:test."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Captura por cámara/OCR validada contra la baraja SSOT de 40 cartas (Priority: P1)

Como jugador de Truco argentino en una partida real, quiero escanear mis 3 cartas físicas con la cámara del dispositivo para obtener automáticamente una mano estructurada (`CartaInput[]`) validada contra la baraja española oficial de 40 cartas y ver de inmediato su evaluación en el flujo existente de mesa, sin alterar ninguna regla del juego.

**Why this priority**: Es la propuesta de valor central de la Fase 3: acelerar la carga de la mano en mesa manteniendo exactitud determinista mediante la validación estricta contra la fuente única de verdad (SSOT) de 40 cartas ya existente en `src/domain/`.

**Independent Test**: Puede probarse de forma independiente suministrando lecturas simuladas o capturas reales de 3 cartas españolas válidas y distintas (por ejemplo `1` de espada, `7` de oro y `5` de copa) a través del adaptador de escáner, verificando que produce un arreglo `CartaInput[]` normalizado con tipos numéricos estrictos, que rechaza cualquier carta fuera de la baraja oficial (`8`, `9`, comodines o palos inexistentes) o duplicada, y que al confirmarse se integra directamente con la evaluación existente sin modificar `src/domain/`.

**Acceptance Scenarios**:

1. **Given** un jugador abre el modo escáner desde la pantalla de selección de mano y otorga permiso de cámara, **When** enfoca y captura 3 cartas físicas distintas de la baraja española oficial (palos `oro`, `copa`, `espada`, `basto`; números `1` a `7` y `10` a `12`) con lectura clara y de alta confianza, **Then** el adaptador produce una colección `CartaInput[]` válida de 3 cartas distintas verificada contra la baraja SSOT de 40 cartas y permite enviar la mano al flujo de evaluación existente.
2. **Given** el reconocimiento OCR interpreta erróneamente un símbolo fuera de la baraja de Truco argentino (como un `8`, un `9`, un comodín, texto arbitrario o un palo no válido) o detecta dos veces la misma carta, **When** el adaptador procesa los resultados crudos de lectura, **Then** filtra o rechaza las entradas inválidas y duplicadas contra la baraja SSOT de 40 cartas y nunca entrega una mano inválida al flujo de evaluación.
3. **Given** una lectura de escáner aprobada por el jugador con 3 cartas válidas y distintas, **When** la mano ingresa al flujo de evaluación de mesa, **Then** la evaluación muestra exactamente la misma jerarquía (`0`–`13`), envido (sin Flor) y consulta "a qué mata" (`mata`/`empata`/`pierde`) que si las cartas hubieran sido cargadas desde el selector manual, sin duplicar reglas ni modificar `src/domain/`.

---

### User Story 2 - Confirmación explícita de lectura ante confianza baja, ambigüedad o captura parcial (Priority: P2)

Como jugador que escanea cartas físicas con iluminación variable, reflejos o ángulo imperfecto, quiero que el sistema me muestre una confirmación explícita cuando una carta tenga confianza baja, candidatos ambiguos o solo se reconozca una parte de la mano, para revisar, corregir, reintentar o aceptar la lectura antes de evaluar mi jugada.

**Why this priority**: Las lecturas ópticas en condiciones reales de mesa nunca son infalibles; una confirmación explícita evita decisiones equivocadas durante una partida real (Principio I) y hace transparente el grado de certeza sin depender solo del color (Principio IV).

**Independent Test**: Puede probarse inyectando respuestas controladas del motor de lectura con (a) confianza por debajo del umbral configurado, (b) múltiples candidatos plausibles para una misma carta (por ejemplo `1` vs `7` o `copa` vs `oro`), y (c) detección parcial de `1` o `2` cartas válidas, comprobando que el flujo exige confirmación o corrección explícita del usuario y jamás avanza silenciosamente con datos inciertos.

**Acceptance Scenarios**:

1. **Given** el escáner detecta 3 cartas válidas pero al menos una tiene un nivel de confianza por debajo del umbral de aceptación automática o presenta candidatos alternativos ambiguos, **When** finaliza la lectura del cuadro, **Then** la interfaz detiene el avance automático, muestra las cartas propuestas junto con una indicación textual y visual clara (no dependiente solo del color) de cuál carta requiere revisión, y ofrece elegir entre candidatos plausibles, reescanear o confirmar explícitamente antes de evaluar.
2. **Given** el escáner detecta únicamente `1` o `2` cartas válidas distintas (captura parcial) o no logra identificar ninguna carta reconocible, **When** concluye el intento de captura, **Then** el sistema informa claramente cuántas cartas válidas fueron reconocidas (`0/3`, `1/3` o `2/3`), permite reintentar la captura o pasar en un toque al selector manual conservando las cartas válidas ya detectadas.
3. **Given** la pantalla de confirmación muestra una lectura propuesta con baja confianza o ambigüedad, **When** el jugador descarta o corrige una carta dudosa y confirma explícitamente las 3 cartas resultantes, **Then** el adaptador valida el `CartaInput[]` final contra la baraja SSOT de 40 cartas y entrega únicamente la mano confirmada por el usuario al flujo de evaluación.

---

### User Story 3 - Fallback manual en un toque hacia el selector existente (Priority: P3)

Como jugador en una partida real donde la cámara no está disponible, el permiso fue denegado, hay poca luz o prefiero corregir a mano, quiero disponer en todo momento de un control visible de un solo toque para volver al selector manual existente conservando las cartas válidas ya reconocidas y liberando la cámara de inmediato.

**Why this priority**: Garantiza continuidad inmediata en la mesa (Principio IV): el escáner nunca debe bloquear la consulta de la mano ni dejar la cámara abierta innecesariamente.

**Independent Test**: Puede probarse desde cualquier estado del escáner (previo al permiso, permiso denegado, cámara no disponible, escaneando en vivo o en pantalla de confirmación parcial) accionando el botón de fallback manual y comprobando que en un solo toque regresa al selector manual existente, precarga de forma segura las `0` a `2` cartas válidas únicas ya detectadas y detiene cualquier flujo de cámara activo.

**Acceptance Scenarios**:

1. **Given** el jugador está en el flujo de escáner (escaneando o revisando una confirmación parcial con `0`, `1` o `2` cartas válidas únicas), **When** pulsa el control de fallback manual ("Elegir manualmente" o equivalente) en un solo toque, **Then** el sistema libera inmediatamente los recursos de cámara activos, regresa al selector manual existente y precarga las cartas válidas únicas ya detectadas para completar o editar la mano sin empezar desde cero.
2. **Given** el dispositivo no cuenta con cámara, el entorno del navegador no soporta captura de video o el usuario deniega el permiso de cámara, **When** el jugador intenta iniciar el escáner, **Then** la interfaz muestra un mensaje claro y accesible en español explicando la indisponibilidad y ofrece el retorno en un toque al selector manual sin errores no controlados ni bloqueo de la aplicación.
3. **Given** el jugador sale del escáner mediante navegación interna (por ejemplo al anotador o al selector) o completa una confirmación exitosa, **When** ocurre la transición de vista, **Then** el adaptador detiene el flujo de cámara y libera el dispositivo sin dejar procesos activos en segundo plano.

---

### User Story 4 - Seguridad anti-XSS, privacidad local, núcleo liviano y verificación por contrato (Priority: P4)

Como usuario de POVtruco y mantenedor del proyecto, quiero que el escáner procese las imágenes localmente sin enviar datos a terceros, renderice toda salida del OCR y estado de cámara sin `innerHTML` inseguro, mantenga el núcleo libre de dependencias pesadas y valide su comportamiento mediante pruebas unitarias y de contrato en `node:test`, sin tocar `docs/baseline/` ni `src/domain/`.

**Why this priority**: Asegura cumplimiento estricto de los Principios II, III, V, VI, VII y VIII de la Constitución, evitando regresiones de seguridad, privacidad, acoplamiento o peso innecesario.

**Independent Test**: Puede verificarse ejecutando la suite automatizada en `node:test` (validación contra baraja SSOT, casos borde de confianza/ambigüedad/duplicados/fallback y contrato con el adaptador de entrada y almacén de mesa), auditando la ausencia de `innerHTML` inseguro con salidas OCR/mensajes, comprobando que `src/domain/` y `docs/baseline/` permanecen sin cambios, y verificando que ninguna imagen ni telemetría sale del dispositivo.

**Acceptance Scenarios**:

1. **Given** una lectura OCR o un error de cámara devuelve texto arbitrario con etiquetas HTML o intentos de inyección de script (por ejemplo `<img src=x onerror=alert(1)>`), **When** la interfaz presenta etiquetas de estado, candidatos, textos de error o nombres de cartas, **Then** todo contenido se renderiza como texto plano seguro mediante nodos del DOM sin usar `innerHTML` inseguro ni ejecutar código.
2. **Given** el jugador utiliza el escáner durante una partida, **When** captura cuadros de cámara y ejecuta el reconocimiento, **Then** el procesamiento ocurre localmente en el dispositivo sin enviar imágenes, video ni datos de la mano a servidores externos ni servicios de telemetría.
3. **Given** la arquitectura modular de POVtruco, **When** se integra el adaptador de escáner y su suite de pruebas, **Then** el núcleo `src/domain/` y la carpeta `docs/baseline/` permanecen completamente intactos, el núcleo no incorpora dependencias pesadas y las pruebas unitarias y de contrato se ejecutan en verde bajo `node:test`.

---

### Edge Cases

- **Cartas inexistentes en Truco argentino**: Si el OCR lee `8`, `9`, `0`, `13`, `comodín`, letras sueltas o un palo inválido, el adaptador DEBE rechazar esas lecturas contra la baraja SSOT de 40 cartas y tratar el resultado como lectura incompleta o inválida, nunca como carta válida.
- **Cartas duplicadas en una misma captura**: Si el motor detecta la misma carta dos veces (por ejemplo dos `7` de espada en el mismo cuadro o en cuadros consecutivos), el adaptador DEBE deduplicar o marcar la colisión para confirmación/corrección y nunca producir una mano con cartas repetidas.
- **Más de 3 cartas visibles en el encuadre**: Si la cámara capta 4 o más cartas sobre la mesa, el sistema DEBE advertir la ambigüedad y solicitar al usuario confirmar exactamente qué 3 cartas componen su mano (o reencuadrar / pasar al selector manual), sin descartar cartas de forma silenciosa y arbitraria.
- **Confianza exactamente en el umbral o ausencia de puntaje de confianza**: Si una lectura no provee métrica de confianza o queda en el límite inferior del umbral definido, el adaptador DEBE tratarla conservadoramente como de baja confianza y exigir confirmación explícita.
- **Permiso de cámara revocado, cámara ocupada o fallo de hardware en mitad de la sesión**: Si el dispositivo pierde acceso a la cámara durante el escaneo, el sistema DEBE capturar el fallo de forma controlada, liberar recursos, informar al usuario en español y ofrecer el fallback manual en un toque conservando las cartas válidas ya capturadas.
- **Navegación o recarga durante el escaneo**: Si el jugador navega a otra vista (por ejemplo al anotador) o cierra/recarga la pestaña mientras la cámara está encendida, el adaptador DEBE detener la captura y liberar la cámara sin corromper la mano ni el marcador ya guardados.
- **Orientación móvil, poca luz y zoom habilitado**: En pantallas móviles pequeñas (vertical u horizontal), los controles de captura, confirmación y fallback manual en un toque DEBEN permanecer visibles sin solapamientos y manteniendo el zoom del navegador habilitado.
- **Indisponibilidad del motor de escaneo o entorno sin cámara**: Si el entorno no soporta cámara o el motor OCR no puede inicializarse, la aplicación DEBE mantener completamente operativo el selector manual y el resto de la mesa sin degradar funciones existentes.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema DEBE integrar la captura por cámara y reconocimiento óptico (OCR) como un adaptador de entrada desacoplado que implemente el contrato de entrada de mano existente y produzca colecciones estructuradas `CartaInput[]` (`{ numero, palo }` con tipos numéricos estrictos), sin modificar `src/domain/` ni duplicar reglas del Truco argentino.
- **FR-002**: Toda carta producida por el adaptador de escáner DEBE validarse y normalizarse estrictamente contra la baraja española SSOT de 40 cartas definida en `src/domain/` (palos `oro`, `copa`, `espada`, `basto`; números `1`–`7` y `10`–`12`; sin `8`, `9` ni comodines; y sin duplicados en la mano de 3 cartas).
- **FR-003**: El adaptador de escáner DEBE evaluar la certeza de cada lectura e identificar explícitamente tres situaciones que bloquean el avance automático: (a) confianza por debajo del umbral mínimo definido, (b) ambigüedad entre candidatos plausibles de número o palo (o más de 3 cartas detectadas en el encuadre), y (c) detección parcial (menos de 3 cartas válidas únicas).
- **FR-004**: Ante cualquiera de las situaciones de FR-003, la interfaz DEBE presentar una confirmación explícita de lectura que muestre claramente las cartas detectadas, el motivo de revisión (confianza baja, ambigüedad o lectura parcial) mediante texto e indicadores independientes del color, y permita al jugador aceptar, corregir/elegir entre candidatos, reescanear o pasar al selector manual antes de evaluar la mano.
- **FR-005**: Incluso cuando las 3 cartas válidas superen el umbral de confianza, el sistema DEBE ofrecer una vista previa clara de las cartas reconocidas antes o en el momento de confirmar la mano, permitiendo corregir en un toque cualquier lectura equivocada sin quedar atrapado en un bucle de cámara.
- **FR-006**: La interfaz del escáner DEBE incluir en todos sus estados (inicio, cámara activa, error/sin permiso y confirmación de lectura) un control accesible de **fallback manual en un toque** que regrese inmediatamente al selector manual existente, precargando de forma defensiva las `0` a `2` cartas válidas únicas ya reconocidas.
- **FR-007**: El adaptador de escáner DEBE gestionar el ciclo de vida de la cámara de forma segura: solicitar permiso únicamente tras una acción explícita del usuario y liberar inmediatamente el dispositivo de cámara al confirmar la mano, activar el fallback manual, ocurrir un error o abandonar la vista de escáner.
- **FR-008**: Todo el procesamiento de video, cuadros e interpretación OCR DEBE ejecutarse localmente en el navegador del usuario, prohibiendo el envío de imágenes, capturas o datos de partida a servidores externos o servicios de telemetría (Principio VI).
- **FR-009**: Toda información proveniente del escáner, del motor OCR, de candidatos alternativos o de errores de dispositivo DEBE renderizarse de forma segura contra XSS, prohibiendo el uso de `innerHTML` inseguro u otros mecanismos que interpreten texto como HTML ejecutable; se DEBE emplear construcción segura de nodos y asignación de texto plano.
- **FR-010**: La integración del escáner NO DEBE incorporar dependencias pesadas en el núcleo de la aplicación ni acoplar `src/domain/` a APIs de navegador o de OCR; si la solución de reconocimiento requiere un motor o dependencia externa en la capa de adaptador, su selección, peso, privacidad y aislamiento DEBEN justificarse previamente en un ADR (Principios II, III y VIII).
- **FR-011**: La interfaz del escáner y de confirmación de lectura DEBE cumplir los requisitos mobile-first y de accesibilidad de POVtruco: idioma en español (`lang="es"`), zoom del navegador habilitado, controles semánticos operables por tacto y teclado, contraste legible, textos alternativos descriptivos y comunicación de confianza/estado independiente del color (Principio IV).
- **FR-012**: Ningún cambio derivado de esta especificación DEBE modificar archivos dentro de `docs/baseline/` ni dentro de `src/domain/` (Principios I y VII).
- **FR-013**: El adaptador de escáner, su lógica de normalización/validación contra la baraja SSOT, el flujo de confirmación explícita (confianza baja, ambigüedad, detección parcial, duplicados y cartas fuera de baraja), el fallback manual con precarga parcial y el cumplimiento del contrato de entrada DEBEN verificarse mediante pruebas unitarias y de contrato automatizadas en `node:test` (Principio V).

### Key Entities *(include if feature involves data)*

- **LecturaCrudaCarta**: Resultado sin validar emitido por el motor de cámara/OCR para una posible carta detectada, compuesto por texto o pares candidatos de número/palo, nivel de confianza numérico (opcional o acotado) y posibles candidatos alternativos.
- **CandidatoCartaValidado**: Representación intermedia validada contra la baraja SSOT de 40 cartas (`CartaInput` válido más metadatos de revisión: nivel de confianza, indicador de ambigüedad y alternativas válidas) que alimenta la confirmación explícita sin contaminar el núcleo de dominio.
- **EstadoSesionEscaner**: Estado explícito en memoria que modela la fase actual del escáner (inactivo, solicitando permiso, escaneando, requiere confirmación, error/no disponible, liberado), las cartas válidas acumuladas (`0`–`3`), las alertas de baja confianza/ambigüedad y el estado de disponibilidad de cámara.
- **ResultadoEntradaMano (Escáner)**: Salida de contrato que entrega `CartaInput[]` validado al almacén de mesa existente cuando la mano de 3 cartas es confirmada, o bien dispara el traspaso de fallback manual con las `0` a `2` cartas válidas únicas ya reconocidas.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En condiciones normales de iluminación con cartas físicas españolas legibles, un jugador puede capturar y confirmar una mano completa de 3 cartas válidas hasta llegar a la vista de evaluación en menos de 20 segundos desde un dispositivo móvil, con 100% de consistencia respecto a las reglas del núcleo de dominio.
- **SC-002**: El 100% de las lecturas simuladas o reales que contengan cartas inválidas (`8`, `9`, comodines, palos inexistentes), duplicadas, con confianza por debajo del umbral, con ambigüedad o con más/menos de 3 cartas son interceptadas antes de la evaluación: 0 manos inválidas o no confirmadas alcanzan la vista de evaluación.
- **SC-003**: El cambio al selector manual mediante fallback se completa en 1 solo toque desde cualquier estado del escáner (incluyendo cámara activa, confirmación parcial o permiso denegado), transfiriendo el 100% de las cartas válidas únicas ya detectadas (`0`–`2`) y liberando la cámara en menos de 1 segundo.
- **SC-004**: El 100% de las pruebas unitarias y de contrato automatizadas del adaptador de escáner junto con la suite previa del repositorio pasan en verde, verificando además 0 modificaciones en el núcleo de reglas de dominio y 0 modificaciones en la auditoría baseline.
- **SC-005**: El 100% de los escenarios de prueba con salidas OCR maliciosas o malformadas (incluyendo cadenas con HTML/scripts) se renderizan como texto plano seguro con 0 ejecuciones de código no autorizado y 0 envíos de datos o imágenes a servidores externos.
- **SC-006**: La interfaz del escáner, la confirmación explícita y el botón de fallback manual superan verificación visual real en resoluciones móvil y de escritorio sin solapamientos, con zoom habilitado, etiquetas en español y estados comprensibles sin depender únicamente del color.

## Assumptions

- **Reutilización del contrato de Fase 2**: Se asume vigente el punto de extensión `HandInputAdapter` y el soporte de precarga parcial (`0`–`2` cartas válidas únicas) del selector manual implementados en `002-ui-y-adaptadores`, de modo que el escáner se conecta como un segundo adaptador de entrada sin modificar `src/domain/` ni la vista de evaluación.
- **Umbral de confianza configurable con valor conservador por defecto**: Dado que el usuario no fijó un porcentaje exacto, se asume un umbral de confianza conservador y configurable (por ejemplo, `0.85` en escala `0`–`1`, a precisar durante la planificación) por debajo del cual siempre se exige confirmación explícita; si el motor no reporta confianza, toda lectura requiere confirmación explícita.
- **Aislamiento de la implementación de cámara/OCR**: El diseño técnico del motor de reconocimiento (por ejemplo heurística local ligera, carga diferida de motor OCR local u opción intercambiable) y su eventual ADR se definirán en la fase de planificación (`/speckit-plan`), manteniendo el núcleo libre de dependencias pesadas y permitiendo inyectar un motor simulado en pruebas `node:test`.
- **Alcance de la Fase 3 frente a futuras iteraciones**:
  - **En alcance**: adaptador de entrada por cámara/OCR produciendo `CartaInput[]` validada contra la baraja SSOT de 40 cartas, confirmación explícita por baja confianza/ambigüedad/detección parcial, fallback manual en un toque con precarga parcial, liberación segura de cámara, renderizado libre de `innerHTML` inseguro, privacidad local y tests unitarios/de contrato en `node:test`.
  - **Fuera de alcance explícito**:
    - Modificación de cualquier regla o archivo dentro de `src/domain/`.
    - Modificación de cualquier archivo dentro de `docs/baseline/`.
    - Reconocimiento remoto en la nube, envío de capturas a servidores externos o telemetría.
    - Entrenamiento de modelos de visión en tiempo real, detección de cartas boca abajo o soporte de barajas no españolas (póker/francesa).
    - Detección de Flor, modalidad a 15 puntos, estrategia de cantos o migración de shell a Astro/PWA (reservados para sus propias especificaciones y ADRs).
