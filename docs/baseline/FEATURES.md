# Features — Inventario Funcional

> **Estado del documento**: Baseline de auditoría (Fase 1). Toda funcionalidad listada está respaldada por el código fuente analizado.

## 1. Funcionalidades principales (Confirmado)

1. **Generación de baraja española de 40 cartas** (`app/main.js:49-61`): crea dinámicamente las cartas de los 4 palos (`oro`, `copa`, `espada`, `basto`) con los números `1–7` y `10–12`, asignando color, peso de truco y valor de envido.
2. **Selección interactiva de mano (3 cartas)** (`app/main.js:84-179`): permite marcar y desmarcar cartas con animación de elevación, notificaciones Toastify y efectos sonoros; bloquea la selección de más de 3 cartas y exige exactamente 3 para continuar.
3. **Evaluación individual de calidad de cartas** (`app/img/pages/cartasElegidas.js:14-23`): clasifica cada una de las 3 cartas elegidas en 5 niveles (`Mala`, `Media`, `Buena`, `Muy Buena`, `Demasiado BUENA`) según su peso.
4. **Consulta de jerarquía ("a qué carta/s mata")** (`app/img/pages/cartasElegidas.js:58-192`): al hacer clic en una carta de la mano, lista las cartas del mazo con menor peso agrupadas por jerarquía (con degradado multicolor y badge `xN`) y ofrece un modal con el detalle de cada grupo.
5. **Cálculo de Envido y recomendación** (`app/img/pages/cartasElegidas.js:194-273`): detecta cartas del mismo palo, calcula el puntaje de envido (o muestra la carta más alta si no hay palo repetido) y muestra un mensaje orientativo sobre si conviene cantar/aceptar.
6. **Guía de Señas y Comunicación** (`app/img/pages/cartasElegidas.js:275-321`): muestra la seña gestual y el dicho tradicional correspondiente a cada una de las 3 cartas elegidas.

## 2. Funcionalidades secundarias (Confirmado)

- **Anotador de puntos de truco (0 a 30)** (`app/img/pages/anotador.html`, `anotador.js`): conteo para 2 jugadores con gráficos de fósforos, distinción visual de malas/buenas y reinicio con confirmación. *(Actualmente inaccesible desde la portada).*
- **Feedback audiovisual**: efectos de sonido al subir/bajar/resetear cartas, advertencias y sumar/quitar fósforos; transiciones CSS de entrada/salida (`fade-in`, `fade-out`).

## 3. Herramientas auxiliares (Confirmado)

- **Reset de selección** (`#btn-reset` en `inicio.html` / `main.js:142-164`): deselecciona todas las cartas elegidas en un clic.
- **Reiniciar mano** (`./inicio.html` en `cartasElegidas.html:17`): permite volver al selector para ingresar una nueva mano.

## 4. Funcionalidades incompletas (Confirmado)

- **Acceso al Anotador desde portada**: el botón existe en `app/index.html:35-38`, pero tiene `href="#"`.
- **Navegación global**: no hay forma de volver a `index.html` desde `inicio.html` ni desde `cartasElegidas.html`, ni de salir de `anotador.html`.
- **Detección de Flor**: si el usuario elige 3 cartas del mismo palo, solo se descarta la menor para calcular envido; no se informa que tiene Flor.
- **Evaluación global de la mano y estrategia de Truco**: no se evalúa la combinación de las 3 cartas como conjunto ni se sugieren jugadas de Truco/Retruco/Vale Cuatro.
- **Cierre de partida en el Anotador**: al llegar a 30 puntos no anuncia ganador ni impide seguir disparando el sonido de sumar fósforo.

## 5. Elementos que parecen no utilizarse / código muerto (Confirmado)

- `app/img/pages/style1.css`: archivo de 1 byte no enlazado.
- `app/sounds/mezclar1.wav` y `app/sounds/mezclar2.wav`: audios no referenciados en ningún script.
- `let params = new URLSearchParams(window.location.search)` (`cartasElegidas.js:1`): nunca usado.
- `let palos = [...]` (`cartasElegidas.js:51-56`): nunca usado.
- `sessionStorage.setItem('tantos', JSON.stringify(repetidas))` (`cartasElegidas.js:272`): guardado pero nunca leído.
- `const player1 = document.getElementById("player1")` y `player2` (`anotador.js:3-4`): los IDs no existen en `anotador.html` (`null`) y el parámetro `player` en `agregarFosforo` no se utiliza.
- Comentarios residuales `//cartas.js`, `// render.js`, `// alertas js` en `app/main.js`: sugieren una modularización planeada pero no implementada.

## 6. Pendiente de investigar / definir

- Confirmar si las funcionalidades ausentes (Flor, evaluación integral de mano, consejos de Truco, persistencia del anotador) forman parte del roadmap deseado para fases futuras.
