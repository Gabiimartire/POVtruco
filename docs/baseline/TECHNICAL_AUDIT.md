# Technical Audit — Calidad Técnica, Riesgos y Prioridades

> **Estado del documento**: Baseline de auditoría (Fase 1). Separa explícitamente los problemas confirmados en código de las hipótesis/riesgos potenciales y de lo pendiente de verificación en ejecución.

---

## 1. Problemas técnicos confirmados

### 1.1 Estructura y navegación
- **Rutas rotas por ubicación de `pages/`**: `pages/` está dentro de `app/img/pages/` en lugar de `app/pages/`, rompiendo `./pages/inicio.html` en `app/index.html:31` y todas las rutas `../main.js`, `../style.css`, `../img/...` y `../sounds/...`.
- **Enlace del Anotador inactivo**: `app/index.html:35` usa `href="#"`.
- **Pantallas sin navegación de retorno**: `anotador.html` está aislado; `inicio.html` y `cartasElegidas.html` no permiten volver a `index.html`.

### 1.2 Errores de lógica y runtime
- **Crash por `sessionStorage` vacío**: abrir `cartasElegidas.html` directamente lanza `TypeError` en `cartas.forEach(...)` (`cartasElegidas.js:8`) porque `cartas` es `null`.
- **Bug de tipos en `peso === 0`**: `carta.peso` se guarda como `string` desde `dataset.peso` (`main.js:114`), provocando que `if (peso === 0)` en `cartasElegidas.js:61` nunca se cumpla para la carta `4`.
- **Mutación accidental de `cartas`**: calcular envido con 3 palos distintos ejecuta `cartas.sort(...)` sobre el array global (`cartasElegidas.js:267`), alterando el orden en vistas posteriores como Señas.
- **Variable `envido` sin asignar con 1 carta**: en `cartasElegidas.js:206-212`, cuando `repetidas.length === 1`, `envido` queda en `0` al evaluar los mensajes cualitativos.
- **Audio disparado de más**: `sonidoReset.play()` se invoca dentro de un `forEach` (`main.js:146`, hasta 3 veces simultáneas); en `anotador.js:70`, `sumarfosforo.mp3` se reproduce incluso cuando el marcador ya está en `30`.

### 1.3 Organización, duplicación y acoplamiento
- **Código duplicado**:
  - Plantilla HTML de carta repetida 4+ veces (`main.js:90`, `cartasElegidas.js:25, 167, 216, 283`).
  - Definición de palos y colores duplicada en `main.js:13`, `cartasElegidas.js:51` (sin usar) y en el `switch` de `cartasElegidas.js:81-87`.
- **Acoplamiento fuerte**: la lógica de negocio del truco está acoplada al DOM y a clases de Tailwind; el estado vive en atributos `dataset.*` (`main.js`) y en `innerHTML` (`anotador.js`).
- **Funciones extensas**: `mostrar_cartas` (83 líneas), `mostrar_tantos` (64 líneas) y `mostrar_senas` (46 líneas) en `cartasElegidas.js`.
- **HTML/CSS inválido o inconsistente**:
  - Cierre duplicado `</span></span>` en `cartasElegidas.js:225`.
  - Clases Tailwind inexistentes `column-3` y `column-2` en `app/index.html:19`.
  - Atributo `lang="en"` en `inicio.html` y `anotador.html` cuando el contenido está en español.

### 1.4 Rendimiento y accesibilidad
- **Carga duplicada de Tailwind Play CDN**: `inicio.html` incluye `https://cdn.tailwindcss.com` dos veces (líneas 6 y 41).
- **Audio sin precarga en anotador**: `anotador.js` instancia `new Audio(...)` en cada clic.
- **Zoom bloqueado en móvil**: `user-scalable=no` y `maximum-scale=1.0` en `index.html`, `inicio.html` y `cartasElegidas.html`.
- **Semántica y teclado**: las cartas y las columnas del anotador son `<div>` clickeables sin `role="button"`, `tabindex` ni eventos de teclado; las imágenes `fosforo*.png` no tienen atributo `alt`.
- **Contraste insuficiente (confirmado por clases)**: etiquetas `text-red-800`, `text-yellow-800` y `text-green-800` sobre fondo `bg-gray-900` en `cartasElegidas.js:15-21`.

---

## 2. Hipótesis y riesgos potenciales (No explotados / Pendientes de validar en vivo)

- **Seguridad (XSS por `innerHTML`)**: `cartasElegidas.js` interpola datos leídos de `sessionStorage` dentro de `innerHTML`. Aunque hoy provienen de `main.js`, cualquier manipulación del almacenamiento o futura entrada de usuario (p. ej. nombres de equipos) abriría un riesgo de XSS.
- **Disponibilidad y CDNs sin versión/SRI**: fallo total de estilos/alertas sin conexión a internet y riesgo de cambios externos en `cdn.tailwindcss.com` y `toastify-js`.
- **Promesas de `.play()` sin manejo de error**: en navegadores móviles con políticas estrictas de audio (o ante 404), `.play()` puede rechazar la promesa sin `.catch()`.
- **Solapamiento visual en móvil**: posible superposición del botón `Reset` (`fixed bottom-4 right-4`) sobre cartas inferiores en `inicio.html`, y del título `"Mata a todas estas"` (`absolute mb-10`) sobre las cartas del modal `mostrarMenuCartas`.

---

## 3. Pendiente de verificación empírica

- Recorrido completo en navegador real (escritorio y móvil) para confirmar errores de consola, comportamiento de audio, contrastes reales y posibles solapamientos de layout. *(No se pudo ejecutar en Fase 1 por falta de `DevToolsActivePort` en Chrome).*

---

## 4. Prioridades sugeridas para futuras fases (Solo propuestas, sin implementar)

1. **Prioridad 1 — Restaurar operación básica**: corregir `app/img/pages/` → `app/pages/`, enlazar el botón Anotador en `index.html`, agregar navegación de retorno y proteger `cartasElegidas.html` ante `sessionStorage` vacío.
2. **Prioridad 2 — Corregir bugs de dominio**: normalizar tipos numéricos (`peso === 0`), evitar mutar `cartas` en el envido, revisar exclusión de cartas propias en jerarquía y definir reglas de Flor/parda.
3. **Prioridad 3 — Evolucionar el Anotador**: persistencia en `localStorage`, nombres editables, soporte 15/30 puntos, aviso de ganador e indicador textual de Malas/Buenas.
4. **Prioridad 4 — Modularizar y profesionalizar build**: separar lógica pura del truco (testeable) de la capa UI, eliminar duplicación y código muerto, y evaluar un build local (Tailwind compilado + soporte offline/PWA).
5. **Prioridad 5 — Accesibilidad y QA móvil**: habilitar zoom, usar elementos semánticos (`<button>`, `alt`), mejorar contrastes y realizar pruebas en navegador real en escritorio y móvil.
