# Screen Inventory — Inventario de Pantallas

> **Estado del documento**: Baseline de auditoría (Fase 1). El comportamiento responsive está documentado a partir del análisis estático de clases HTML/Tailwind; su verificación visual en navegador real queda **pendiente de verificar**.

---

## 1. Portada / Bienvenida

- **Nombre**: Iniciar / Portada TUTOTRUCO
- **Archivo**: `app/index.html` (`<title>Iniciar</title>`)
- **Objetivo**: Pantalla inicial de presentación y acceso al selector de cartas y al anotador.
- **Componentes principales**:
  - Firma de autor (`Gabriel Mártire©`).
  - Encabezado `<h1>` "TUTOTRUCO" con animación `.fade-in`.
  - Subtítulo `<h2>` "Haga click en comenzar".
  - Dos enlaces estilizados como botones con `animate-pulse`: **Comenzar** y **Anotador**.
- **Acciones disponibles**:
  - Clic en **Comenzar** → apunta a `./pages/inicio.html` (**roto** por la ubicación actual `app/img/pages/inicio.html`).
  - Clic en **Anotador** → apunta a `#` (**no navega**).
- **Navegación relacionada**: es el punto de entrada raíz; ninguna otra pantalla tiene enlace de retorno hacia aquí.
- **Comportamiento responsive**:
  - *Confirmado en código*: centrado vertical a pantalla completa (`h-screen flex flex-col items-center justify-center`). Contiene clases inválidas en Tailwind (`column-3`, `column-2`). Bloquea el zoom en móvil (`user-scalable=no`).
  - *Pendiente de verificar*: apariencia visual real en dispositivos móviles y escritorio.

---

## 2. Selector de Cartas

- **Nombre**: Inicio / Selector de Cartas
- **Archivos**: `app/img/pages/inicio.html`, `app/main.js`, `app/style.css` (`<title>Inicio</title>`)
- **Objetivo**: Permitir al usuario elegir las 3 cartas de su mano entre las 40 cartas del mazo.
- **Componentes principales**:
  - Firma de autor y `<header>` con título "Elegí las 3 cartas que te tocaron".
  - Botón **Aceptar** (`#btn-aceptar`).
  - Contenedor flexible de 40 tarjetas de cartas (`#contenedor-de-cartas`).
  - Botón flotante **Reset** (`#btn-reset`) dentro de `<footer>`.
  - Alertas modales (SweetAlert2) y notificaciones flotantes (Toastify).
- **Acciones disponibles**:
  - Clic en carta: selecciona o deselecciona la carta (máximo 3), con animación, sonido y toast.
  - Clic en **Reset**: deselecciona todas las cartas.
  - Clic en **Aceptar**: valida que haya exactamente 3 cartas, persiste `cartas` y `mazo` en `sessionStorage`, aplica `.fade-out` y navega a `cartasElegidas.html` tras 200 ms.
- **Navegación relacionada**: avanza a `cartasElegidas.html`. No ofrece botón para volver a `index.html` ni ir al anotador. *(Actualmente `../main.js`, `../style.css`, `../img/fosforo5.png` y `../sounds/*` fallan con 404 por estar en `app/img/pages/`).*
- **Comportamiento responsive**:
  - *Confirmado en código*: las cartas se acomodan con `flex-wrap`. El botón **Reset** se fija abajo a la derecha en móvil (`fixed bottom-4 right-4`) y pasa arriba a la izquierda desde `md:` (`md:top-4 md:left-4`). El `<h1>` cambia de blanco `text-2xl` a azul `md:text-3xl md:text-blue-500`.
  - *Hipótesis / Pendiente de verificar*: el botón flotante `Reset` podría tapar cartas inferiores en pantallas móviles pequeñas.

---

## 3. Cartas Elegidas (Análisis de Mano)

- **Nombre**: Cartas Elegidas
- **Archivos**: `app/img/pages/cartasElegidas.html`, `app/img/pages/cartasElegidas.js`, `app/style.css` (`<title>Cartas Elegidas</title>`)
- **Objetivo**: Mostrar las 3 cartas seleccionadas con su calidad y habilitar las vistas de jerarquía, envido y señas.
- **Componentes principales**:
  - Barra superior con enlace **Reiniciar** (`./inicio.html`) y botón **ENVIDO** (`#btn-tantos`).
  - Título instructivo "Toca una carta para saber a que carta/s mata".
  - Botón **Señas y Comunicacion** (`#btn-senas`).
  - Fila superior (`#cartas-seleccionadas`) con las 3 cartas y su calificación encima.
  - Área de resultados dinámica (`#contenedor-de-cartas`) que se reemplaza según la acción elegida.
  - Modal dinámico (`mostrarMenuCartas`) con overlay oscuro y botón de cierre `✖`.
- **Acciones disponibles**:
  - Clic en cualquiera de las 3 cartas → renderiza las cartas inferiores agrupadas por peso.
  - Clic en una carta/grupo vencido → abre el modal `"Mata a todas estas"`.
  - Clic en **ENVIDO** → muestra las cartas usadas para el envido, el puntaje y una recomendación.
  - Clic en **Señas y Comunicacion** → muestra las 3 cartas con su seña y dicho.
  - Clic en **Reiniciar** → vuelve a `./inicio.html`.
- **Navegación relacionada**: regresa a `./inicio.html`. No hay acceso a `index.html` ni a `anotador.html`. *(Si se accede directamente sin `sessionStorage`, la pantalla falla con `TypeError`).*
- **Comportamiento responsive**:
  - *Confirmado en código*: usa prefijos `sm:` para escalar tarjetas (`w-20 h-32` → `sm:w-24 sm:h-36`), tipografía y márgenes.
  - *Hipótesis / Pendiente de verificar*: contraste de etiquetas de calidad sobre `bg-gray-900` y posicionamiento del título `absolute mb-10` dentro del modal en pantallas chicas.

---

## 4. Anotador de Puntos

- **Nombre**: Anotador
- **Archivos**: `app/img/pages/anotador.html`, `app/img/pages/anotador.js` (`<title>Anotador</title>`)
- **Objetivo**: Llevar el tanteador de 0 a 30 puntos para dos jugadores con gráficos de fósforos.
- **Componentes principales**:
  - Cabecera dividida en 2 columnas (`Player 1` y `Player 2`) con puntaje numérico (`#player1Score`, `#player2Score`).
  - Dos columnas clickeables (`#scoreboardP1`, `#scoreboardP2`) con 3 imágenes `fosforo*.png` cada una.
  - Dos botones **Sacar 1** (`#resta1`, `#resta2`) y botón **Reset** (`#reset`).
- **Acciones disponibles**: sumar 1 punto tocando la columna del jugador, restar 1 punto con "Sacar 1", reiniciar ambos marcadores con "Reset" (previa confirmación `window.confirm`).
- **Navegación relacionada**: pantalla completamente aislada (sin botón de regreso y con acceso deshabilitado desde `index.html`). *(Rutas `../img/fosforo*.png` y `../sounds/*.mp3` rotas por la ubicación actual `app/img/pages/`).*
- **Comportamiento responsive**:
  - *Confirmado en código*: layout simétrico `w-1/2` sin breakpoints específicos (`sm:`/`md:`).
  - *Pendiente de verificar*: legibilidad y ajuste de `text-3xl`/`text-4xl` y botones `w-32` en pantallas móviles angostas.
