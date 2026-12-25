# Feature Specification: Núcleo Puro de Dominio y Anotador de POVtruco (Fase 1)

**Feature Branch**: `001-dominio-puro-anotador`

**Created**: 2026-12-25

**Status**: Draft

**Input**: User description: "Especificar el núcleo puro de dominio y el anotador de POVtruco (Fase 1, sin escáner de cámara ni migración completa a Astro todavía): Objetivo: Extraer y formalizar en módulos puros (independientes del DOM, de CSS y de cualquier framework) la lógica de juego y puntuación, para que pueda testearse y reutilizarse luego en cualquier interfaz (HTML/JS actual, isla de Astro o PWA). Usuarios y flujos clave: 1. Selección de mano: elegir 3 cartas distintas de la baraja española de 40 cartas (palos oro, copa, espada, basto; números 1-7 y 10-12, sin 8, 9 ni comodines) y obtener evaluación inmediata (jerarquía de 14 niveles, envido sin mutar la mano original y consulta 'a qué mata', reportando 'empata' cuando corresponda). 2. Anotador: llevar puntaje de 0 a 30 (malas 0-15, buenas 16-30) con suma/resta segura, sin desbordes ni negativos, y deshacer (undo). 3. Contrato agnóstico de entrada: aceptar una mano como Carta[] tanto desde selector manual como desde un futuro adaptador de escáner con fallback manual. Reglas cerradas de dominio: Sin Flor; consulta 'a qué mata' contempla explícitamente 'empata' ante igualdad de jerarquía/peso. Restricciones constitucionales (Principios I-VIII): No modificar docs/baseline/; inmutabilidad y tipos numéricos estrictos; prevención de XSS y validación segura de persistencia (sessionStorage en baseline; localStorage solo si se aprueba en spec/ADR). Fuera de alcance: detección de Flor, escáner de cartas por cámara/OCR, modalidad 15 puntos y estrategia de cantos. Criterios de aceptación: pruebas unitarias cubriendo 4 (peso 0), 1 de espada (peso 13), empates ('empata'), envido (2 cartas, 3 cartas con figuras, 3 palos distintos), no mutación y límites 0, 15, 16, 30."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Selección y evaluación completa de una mano de Truco (Priority: P1)

Como jugador principiante o intermedio de Truco argentino, quiero elegir 3 cartas distintas de la baraja española de 40 cartas y recibir de inmediato su evaluación completa —jerarquía individual en los 14 niveles oficiales, puntaje exacto de envido y consulta de a qué cartas mata, empata o pierde cada carta— para tomar decisiones rápidas y confiables durante una partida real.

**Why this priority**: Es el valor central de POVtruco. Sin reglas exactas, deterministas y verificables de mazo, jerarquía, envido y comparación de cartas, la aplicación no cumple su propósito principal.

**Independent Test**: Puede verificarse de forma totalmente aislada invocando las reglas de dominio con manos válidas e inválidas de 3 cartas y comprobando resultados exactos de jerarquía (niveles 0 a 13), cálculo de envido sin alteración de la mano original y clasificación de comparación (`mata`, `empata`, `pierde`) sin necesidad de interfaz gráfica.

**Acceptance Scenarios**:

1. **Given** una baraja española oficial de 40 cartas (palos oro, copa, espada y basto; números 1 a 7 y 10 a 12), **When** el jugador selecciona 3 cartas distintas válidas, **Then** el sistema acepta la mano y devuelve la evaluación inmediata de cada carta según la jerarquía oficial de 14 niveles (desde peso numérico `0` para los cuatro `4` hasta peso numérico `13` para el `1` de espada).
2. **Given** una mano válida con 2 cartas del mismo palo (por ejemplo `7` de oro, `5` de oro y `1` de espada), **When** se calcula el envido, **Then** el sistema devuelve `32` (`7 + 5 + 20`) y conserva exactamente el mismo orden y contenido de la mano original sin mutarla.
3. **Given** una mano válida con 3 cartas del mismo palo incluyendo figuras (por ejemplo `12` de copa, `6` de copa y `4` de copa), **When** se calcula el envido, **Then** el sistema suma los dos mayores valores de envido más 20 (devolviendo `30` en el ejemplo), no reporta ni calcula Flor, y mantiene intacta la mano original.
4. **Given** una mano válida con 3 cartas de palos distintos (por ejemplo `10` de oro, `7` de basto y `3` de espada), **When** se calcula el envido, **Then** el sistema devuelve el mayor valor nominal de envido entre las tres cartas (`7` en el ejemplo, o `0` si las tres son figuras de palos distintos).
5. **Given** cualquier carta válida de la baraja, **When** el jugador consulta "a qué mata", **Then** el sistema compara su nivel de jerarquía contra el resto de la baraja española de 40 cartas e informa con claridad a qué cartas mata, con cuáles **empata** (igual nivel de jerarquía) y ante cuáles pierde; en particular, el `4` (peso `0`) no mata a ninguna carta y empata con los otros tres `4`, mientras que el `1` de espada (peso `13`) mata a las otras 39 cartas y no empata con ninguna.

---

### User Story 2 - Seguimiento seguro del puntaje en el anotador con deshacer (Priority: P2)

Como jugador que lleva la cuenta de una partida de Truco a 30 puntos, quiero sumar y restar puntos de forma segura para ambos equipos, ver claramente si cada equipo está en malas (0 a 15) o buenas (16 a 30), y deshacer errores accidentales de tanteo para no perder el control del marcador durante la mesa.

**Why this priority**: El anotador es el segundo flujo esencial durante una partida real y complementa la consulta de la mano; requiere garantías estrictas de límites y recuperación ante errores de toque.

**Independent Test**: Puede probarse de manera independiente ejecutando secuencias de suma, resta, deshacer y reinicio sobre el estado del anotador, verificando los límites `0`, `15`, `16` y `30`, la transición malas/buenas y la reversión paso a paso del historial.

**Acceptance Scenarios**:

1. **Given** un marcador iniciado en `0` puntos para ambos equipos, **When** se suman puntos a un equipo, **Then** el puntaje avanza dentro del rango `0` a `30`, clasificando `0` a `15` como **malas** y `16` a `30` como **buenas** (con transición exacta al pasar de `15` a `16`).
2. **Given** un equipo con `0` puntos, **When** se intenta restar 1 o más puntos, **Then** el puntaje permanece en `0` sin generar valores negativos ni entradas espurias en el historial de deshacer.
3. **Given** un equipo con `30` puntos (o cerca del tope, por ejemplo `29` y se intenta sumar `3`), **When** se intenta superar el límite superior, **Then** el puntaje se mantiene acotado a un máximo de `30`, señala que se alcanzó el puntaje ganador de la partida y no produce desbordes.
4. **Given** una secuencia de cambios válidos en el marcador, **When** el jugador ejecuta la acción **deshacer**, **Then** el marcador vuelve exactamente al estado inmediatamente anterior (incluyendo el retorno correcto de buenas a malas si pasa de `16` a `15`), y si no quedan cambios previos, deshacer no altera el estado ni produce errores.

---

### User Story 3 - Contrato agnóstico de entrada de mano y validación segura de datos (Priority: P3)

Como responsable de evolucionar POVtruco hacia distintas interfaces (la interfaz web actual, futuras vistas modulares o un futuro adaptador de cámara con respaldo manual), quiero que el núcleo de dominio acepte cualquier mano como una lista estructurada de cartas independiente de su origen y valide rigurosamente datos provenientes de almacenamiento local o entradas externas, para reutilizar las mismas reglas sin duplicar lógica ni exponer la aplicación a datos corruptos o inyección de contenido.

**Why this priority**: Garantiza la reutilización real en fases futuras (otras interfaces o un escáner con respaldo manual) y cumple con los requisitos constitucionales de arquitectura y seguridad desde la Fase 1.

**Independent Test**: Puede verificarse entregando colecciones de cartas desde distintos productores simulados (selector manual y adaptador de entrada simulado con respaldo manual) y alimentando datos persistidos malformados, corruptos o con texto malicioso para comprobar rechazo controlado o recuperación segura sin dependencia de pantalla.

**Acceptance Scenarios**:

1. **Given** una lista de 3 cartas válidas generada tanto por selección manual como por un adaptador externo simulado (por ejemplo, resultado de un futuro escáner o corrección manual posterior), **When** se envía esa colección al núcleo de dominio, **Then** el núcleo produce exactamente el mismo resultado de evaluación determinista sin depender de cómo se obtuvo la mano.
2. **Given** datos previamente guardados de mano o marcador que resultan vacíos, incompletos, con formato inválido o con valores fuera de rango (por ejemplo cartas inexistentes como un `8` de oro o un puntaje de `-5` o `45`), **When** el sistema intenta restaurar el estado, **Then** valida la estructura y los tipos estrictos, descarta el estado inválido y se recupera de forma segura a un estado inicial válido sin fallar ni corromper la sesión.
3. **Given** cadenas de texto provenientes de almacenamiento de sesión o entradas externas con contenido potencialmente peligroso (por ejemplo etiquetas o código incrustado), **When** el sistema procesa o expone información del dominio para su presentación, **Then** trata los valores únicamente como datos estructurados y texto plano seguro, impidiendo la ejecución de contenido no autorizado.

---

### Edge Cases

- **Cartas inválidas o fuera de la baraja de 40 cartas**: Intentar crear o evaluar cartas con número `8`, `9`, `0`, valores negativos, números mayores a `12`, comodines o palos distintos a `oro`, `copa`, `espada`, `basto` debe rechazarse con un error claro y verificable.
- **Mano con cardinalidad incorrecta o cartas duplicadas**: Entregar `0`, `1`, `2` o `4` cartas, o una mano con cartas repetidas (por ejemplo dos `1` de espada), debe rechazarse explícitamente sin producir cálculos parciales engañosos.
- **Comparación estricta con peso cero (`4`)**: El peso `0` de los cuatro `4` debe evaluarse siempre como un número válido (nunca interpretarse como ausente, falso o vacío) tanto al ordenar como al consultar "a qué mata".
- **Envido con figuras**: Dos figuras del mismo palo deben sumar `20` (`0 + 0 + 20`); tres figuras del mismo palo deben sumar `20` (sin reportar Flor); tres figuras de palos distintos deben devolver `0`.
- **Inmutabilidad ante evaluaciones sucesivas**: Consultar envido, jerarquía y "a qué mata" en cualquier orden sobre la misma mano no debe reordenar ni alterar la colección original ni sus cartas.
- **Límites exactos del anotador**: Transiciones exactas en `0`, `15` (último punto de malas), `16` (primer punto de buenas) y `30` (tope ganador), incluyendo restas desde `0`, sumas desde `30`, sumas de más de 1 punto que excederían `30`, y deshacer repetido hasta vaciar el historial.
- **Almacenamiento ausente o corrupto**: Si los datos persistidos en la sesión están dañados, truncados, modificados manualmente con tipos incorrectos (por ejemplo números guardados como texto o campos faltantes) o el almacenamiento no está disponible, el sistema debe degradar limpiamente a un estado vacío/inicial válido.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El núcleo de dominio DEBE definir como fuente única de verdad la baraja española de exactamente 40 cartas: 4 palos (`oro`, `copa`, `espada`, `basto`) y 10 números por palo (`1`, `2`, `3`, `4`, `5`, `6`, `7`, `10`, `11`, `12`), excluyendo `8`, `9` y comodines.
- **FR-002**: El núcleo de dominio DEBE validar que toda mano a evaluar contenga exactamente 3 cartas válidas y distintas entre sí, rechazando manos incompletas, excedidas, con cartas duplicadas o con cartas fuera de la baraja oficial.
- **FR-003**: El núcleo de dominio DEBE asignar a cada carta su nivel oficial de jerarquía del Truco argentino en una escala estrictamente numérica de 14 niveles (`0` a `13`), donde `0` corresponde a los cuatro `4` y `13` al `1` de espada, sin coerciones implícitas de tipo ni ambigüedad cuando el peso es `0`.
- **FR-004**: El núcleo de dominio DEBE calcular el puntaje de envido de una mano válida aplicando las reglas oficiales: cartas `1` a `7` por su valor nominal, figuras (`10`, `11`, `12`) con valor `0`; con 2 cartas del mismo palo, suma de ambas más `20`; con 3 cartas del mismo palo, suma de las 2 de mayor valor de envido más `20`; con 3 cartas de palos distintos, el mayor valor de envido individual (`0` a `7`).
- **FR-005**: El cálculo de envido y cualquier otra evaluación de mano NO DEBEN mutar el orden ni el contenido de la colección original de cartas recibida ni de los objetos carta individuales.
- **FR-006**: El núcleo de dominio NO DEBE implementar detección, aviso ni cálculo de Flor.
- **FR-007**: El núcleo de dominio DEBE proveer la consulta "a qué mata" para cualquier carta válida frente a las demás cartas de la baraja de 40 cartas, clasificando explícitamente cada carta comparada en tres resultados mutuamente excluyentes: **mata** (peso estrictamente mayor), **empata** (peso estrictamente igual) y **pierde** (peso estrictamente menor).
- **FR-008**: La consulta "a qué mata" DEBE evaluar contra la baraja estándar de 40 cartas (excluyendo únicamente la propia carta consultada), sin implementar exclusión automática de las otras cartas de la mano del jugador.
- **FR-009**: El módulo de anotador DEBE gestionar el puntaje de dos equipos en modalidad a 30 puntos, restringiendo cada puntaje estrictamente al intervalo entero `0` a `30`, y clasificando el tramo de cada equipo en **malas** (`0` a `15`) y **buenas** (`16` a `30`).
- **FR-010**: El módulo de anotador DEBE soportar operaciones seguras de suma, resta y reinicio que impidan puntajes negativos y desbordes por encima de `30`, indicando de forma explícita cuándo un equipo alcanza el tope ganador de `30` puntos.
- **FR-011**: El módulo de anotador DEBE mantener un historial de cambios que permita **deshacer** (undo) paso a paso los cambios efectivos de puntaje hasta el estado inicial, sin producir errores ni efectos secundarios cuando el historial está vacío o cuando una operación previa no modificó el puntaje.
- **FR-012**: El núcleo de dominio y el anotador DEBEN ser completamente independientes de la interfaz gráfica, del diseño visual y de cualquier mecanismo de presentación, exponiendo operaciones puras y deterministas basadas en estado explícito e inmutable.
- **FR-013**: La evaluación de manos DEBE aceptar un contrato agnóstico de entrada consistente en una colección de 3 cartas estructuradas, de modo que funcione de manera idéntica tanto desde un selector manual como desde un futuro adaptador de escáner con respaldo manual.
- **FR-014**: Toda lectura o restauración de estado desde almacenamiento de sesión (por ejemplo, mano seleccionada o marcador) DEBE validar existencia, formato, estructura, tipos numéricos estrictos y rangos válidos antes de aceptarlo, degradando de forma segura a un estado inicial válido ante datos corruptos o ausentes.
- **FR-015**: La información producida o validada por el dominio y el anotador DEBE tratarse de forma segura para prevenir inyección de contenido malicioso (XSS), garantizando que ningún dato persistido o externo se interprete como código ejecutable.
- **FR-016**: El trabajo derivado de esta especificación NO DEBE modificar ningún archivo dentro de `docs/baseline/`, preservando intacto el registro histórico de auditoría.

### Key Entities *(include if feature involves data)*

- **Carta**: Representa un naipe único de la baraja española de 40 cartas. Atributos esenciales: palo (`oro`, `copa`, `espada`, `basto`), número (`1`–`7`, `10`–`12`), peso de jerarquía (`0`–`13`, numérico estricto) y valor de envido (`0`–`7`, numérico estricto).
- **Mano**: Colección ordenada e inmutable de exactamente 3 cartas distintas pertenecientes a la baraja oficial. Constituye el contrato agnóstico de entrada compartido entre el selector manual y cualquier adaptador futuro.
- **Evaluación de Mano**: Resultado determinista generado a partir de una Mano. Incluye el detalle jerárquico de cada carta, el puntaje exacto de envido (con indicación de las cartas que aportan al envido cuando corresponde, sin Flor) y la consulta comparativa por carta.
- **Resultado de Comparación ("A qué mata")**: Clasificación de una carta frente a las otras 39 cartas de la baraja en tres conjuntos bien definidos: cartas a las que **mata**, cartas con las que **empata** y cartas ante las que **pierde**.
- **Estado del Anotador**: Estado explícito e inmutable del tanteo de una partida a 30 puntos. Contiene el puntaje entero (`0`–`30`), la zona (`malas` o `buenas`) y el indicador de victoria de cada uno de los dos equipos, junto con el historial de estados previos para soportar la operación de deshacer.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El 100% de las 40 cartas de la baraja española se clasifican de forma determinista y exacta en los 14 niveles oficiales de jerarquía (`0` a `13`), verificándose explícitamente el `4` con peso `0` y el `1` de espada con peso `13`.
- **SC-002**: El 100% de los casos de prueba de envido (2 cartas del mismo palo, 3 cartas del mismo palo con y sin figuras, 3 cartas de palos distintos y manos compuestas solo por figuras) devuelven el puntaje oficial esperado con 0 mutaciones sobre la mano original.
- **SC-003**: El 100% de las consultas "a qué mata" sobre cartas con empate posible (por ejemplo `4`, `5`, `6`, `7` falsos, `10`, `11`, `12`, `1` falsos, `2`, `3`) y sobre cartas únicas (`7` de oro, `7` de espada, `1` de basto, `1` de espada) reportan con exactitud las particiones `mata`, `empata` y `pierde` sumando siempre las 39 cartas restantes de la baraja.
- **SC-004**: El 100% de las operaciones del anotador respetan los límites `0`, `15`, `16` y `30` (sin negativos ni desbordes) y permiten revertir mediante deshacer cualquier secuencia válida de anotaciones hasta recuperar el estado inicial exacto.
- **SC-005**: El 100% de la suite de pruebas automatizadas del núcleo de dominio y del anotador se ejecuta y aprueba en un entorno aislado sin depender de navegador, interfaz gráfica ni estilos visuales.
- **SC-006**: El 100% de los casos de entrada inválida o persistencia corrupta (cartas inexistentes, duplicadas, manos incompletas, puntajes fuera de rango o texto malicioso) son rechazados o recuperados a un estado seguro sin excepciones no controladas ni modificación de `docs/baseline/`.

## Assumptions

- **Alcance de persistencia en Fase 1**: El núcleo puro opera sobre estado en memoria y provee validación/serialización agnóstica; en el estado actual (baseline), cualquier persistencia activa en la interfaz se mantiene acotada al almacenamiento de sesión (`sessionStorage`). El paso a persistencia prolongada (`localStorage`) queda fuera de esta fase salvo aprobación posterior mediante especificación y ADR.
- **Equipos del anotador**: Se modela una partida estándar de Truco entre dos bandos (por defecto identificados como "Nosotros" y "Ellos"), cada uno con su propio contador `0`–`30`.
- **Fuera de alcance explícito en esta especificación**:
  - Detección o cálculo de **Flor**.
  - Escáner de cartas por cámara, visión artificial u OCR (solo se define el contrato agnóstico de entrada de 3 cartas que permitirá conectarlo en una fase posterior).
  - Migración completa a un nuevo framework o arquitectura web (por ejemplo Astro o PWA completa).
  - Modalidad de anotador a **15 puntos**.
  - Estrategia o asistente de cantos (Truco, Retruco, Vale Cuatro, Envido cantado).
  - Exclusión de las otras cartas propias de la mano en la consulta "a qué mata".
- **Preservación de documentación histórica**: Todos los archivos bajo `docs/baseline/` permanecen estrictamente en solo lectura.
