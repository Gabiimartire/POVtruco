# Scorekeeper — Análisis del Anotador

> **Estado del documento**: Baseline de auditoría (Fase 1).

## 1. Archivos y recursos asociados (Confirmado)

- **Vista**: `app/img/pages/anotador.html` (41 líneas).
- **Lógica**: `app/img/pages/anotador.js` (125 líneas).
- **Imágenes**: `app/img/fosforo0.png` a `app/img/fosforo5.png` (referenciadas como `../img/fosforo*.png`).
- **Sonidos**: `app/sounds/sumarfosforo.mp3` y `app/sounds/quitarfosforo.mp3` (referenciados como `../sounds/*.mp3`).

## 2. Acceso y navegación (Confirmado)

- **Acceso desde la app**: actualmente **inaccesible**. En `app/index.html:35-38`, el enlace **Anotador** tiene `href="#"`.
- **Acceso directo**: solo es posible abriendo la URL directa de `anotador.html`, pero actualmente todas sus imágenes y sonidos dan **404** porque `pages/` está anidada en `app/img/pages/` en lugar de `app/pages/`.
- **Retorno**: la pantalla no tiene ningún enlace o botón para volver a la portada ni al asistente de cartas.

## 3. Contabilización de puntos y representación visual (Confirmado)

- **Almacenamiento del estado**: los puntos viven directamente en el contenido HTML de `#player1Score` y `#player2Score` (inician en `"0"`), con un rango de `0` a `30`.
- **Sumar puntos (+1)**: hacer clic en cualquier parte de `#scoreboardP1` o `#scoreboardP2` incrementa el puntaje si es `< 30`, actualiza los fósforos y reproduce `sumarfosforo.mp3`.
  - **Bug confirmado (`anotador.js:65-72`)**: cuando el puntaje ya llegó a `30`, el número deja de subir, pero cada clic adicional sigue reproduciendo `sumarfosforo.mp3` y ejecutando `actualizarFosforos(...)`.
- **Restar puntos (-1)**: los botones `#resta1` y `#resta2` ("Sacar 1") decrementan el puntaje si es `> 0`, reproducen `quitarfosforo.mp3` y actualizan los fósforos.
- **Reiniciar**: el botón `#reset` abre un `window.confirm("¿Estás seguro que quieres reiniciar el marcador?")`; si se acepta, pone ambos marcadores en `0`, reinicia los fósforos y restaura los colores.
- **Fósforos**: cada jugador tiene 3 cajas (`box1..3` / `box1_2..3_2`) que muestran de 0 a 5 fósforos cada una, cubriendo tandas de 15 puntos:
  - `0..15`: primera tanda (malas).
  - `16..30`: segunda tanda (buenas), reiniciando el llenado visual de las 3 cajas desde `score - 15`.
- **Indicador de Malas / Buenas (`buenasYmalas`, líneas 82-90)**:
  - `<= 15`: fondo rojo (`bg-red-500 text-white`).
  - `> 15`: fondo verde (`bg-green-400 text-black`).

## 4. Manejo de equipos y persistencia (Confirmado)

- **Equipos**: nombres fijos `"Player 1"` y `"Player 2"` (en inglés), no editables desde la UI.
- **Referencias muertas en JS**: `anotador.js:3-4` busca `getElementById("player1")` y `getElementById("player2")`, que no existen en `anotador.html` (devuelven `null`), y pasa esa referencia como tercer parámetro no utilizado a `agregarFosforo`.
- **Guardar partidas / Persistencia**: **inexistente**. No utiliza `localStorage` ni `sessionStorage`; cualquier recarga de página reinicia el partido a `0 - 0`.

## 5. Limitaciones confirmadas

1. Solo admite partidas a **30 puntos** (sin opción a 15 puntos).
2. No anuncia al ganador al llegar a 30 ni bloquea la suma/sonido.
3. No muestra etiquetas textuales de **"Malas"** / **"Buenas"** (depende únicamente del color de fondo).
4. Sin historial de manos ni opción de deshacer más allá de restar de a 1 punto.
5. Instancia `new Audio(...)` en cada clic sin precarga.
6. Aislado del resto de la aplicación (sin navegación de entrada ni salida).

## 6. Pendiente de verificar / definir

- Verificación visual en navegador real (especialmente el ajuste de las dos columnas en pantallas móviles angostas).
- Definir si el anotador futuro deberá permitir nombres de equipos editables, modalidad a 15/30 puntos, persistencia en `localStorage` y acceso simultáneo mientras se consulta el asistente.
