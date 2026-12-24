# Tech Stack — Tecnologías y Persistencia

> **Estado del documento**: Baseline de auditoría (Fase 1).

## 1. Lenguajes y estándares (Confirmado)

- **HTML5**: 4 documentos estáticos (`index.html`, `inicio.html`, `cartasElegidas.html`, `anotador.html`).
- **CSS3**: hoja mínima `app/style.css` (12 líneas) y un bloque `<style>` inline en `app/index.html`.
- **JavaScript Vanilla (ES6+)**: 3 archivos (`app/main.js`, `app/img/pages/cartasElegidas.js`, `app/img/pages/anotador.js`), cargados como scripts clásicos (sin `type="module"`, sin TypeScript, sin transpilación).

## 2. Frameworks y bibliotecas externas (Confirmado)

Todas las dependencias se cargan mediante CDN en tiempo de ejecución; no existen copias locales ni gestor de paquetes.

| Biblioteca | URL / Origen | Versión | Uso en el proyecto |
| :--- | :--- | :--- | :--- |
| **Tailwind CSS (Play CDN)** | `https://cdn.tailwindcss.com` | **Sin versión fijada** | Estilos utilitarios en las 4 pantallas. En `inicio.html` se incluye **dos veces** (líneas 6 y 41). |
| **SweetAlert2** | `https://cdn.jsdelivr.net/npm/sweetalert2@11` y `sweetalert2.min.css` | `11.x` (rango mayor) | Alertas de validación en `inicio.html` / `main.js` (cuando no hay exactamente 3 cartas o al intentar elegir una 4.ª). |
| **Toastify-js** | `https://cdn.jsdelivr.net/npm/toastify-js` y `toastify.min.css` | **Sin versión fijada** | Notificaciones al agregar, quitar o resetear cartas en `inicio.html` / `main.js`. |

## 3. Herramientas de construcción, ejecución y pruebas (Confirmado)

- **Gestor de paquetes (`package.json`)**: no existe.
- **Bundler / compilador (Vite, Webpack, Tailwind CLI, etc.)**: no existe.
- **Linter / formateador**: no existe.
- **Tests automatizados**: no existen.
- **Ejecución**: requiere únicamente abrir los archivos HTML o servir `app/` con un servidor HTTP estático (recomendado para evitar restricciones de `sessionStorage` o rutas en `file://`).

## 4. Backend, API y base de datos (Confirmado)

- **Backend**: no existe.
- **APIs externas**: no se consumen APIs de datos (solo CDNs estáticos de UI).
- **Base de datos**: no existe. Toda la lógica corre en el navegador del cliente.

## 5. Mecanismos de persistencia (Confirmado)

- **`sessionStorage`**: único mecanismo utilizado, limitado al ciclo de vida de la pestaña del navegador:
  - `cartas`: array JSON con las 3 cartas seleccionadas (escrito en `app/main.js:172`, leído en `app/img/pages/cartasElegidas.js:5`).
  - `mazo`: array JSON con las 40 cartas generadas (escrito en `app/main.js:173`, leído en `app/img/pages/cartasElegidas.js:6`).
  - `tantos`: array JSON con las cartas del envido (escrito en `app/img/pages/cartasElegidas.js:272`, **nunca leído**).
- **`localStorage`, cookies, IndexedDB**: no utilizados. El anotador no persiste datos entre recargas.

## 6. Riesgos tecnológicos asociados (Hipótesis / Riesgos potenciales)

- **Dependencia estricta de conexión**: sin acceso a internet, Tailwind Play CDN, SweetAlert2 y Toastify fallan, rompiendo tanto la presentación como las validaciones con `Swal.fire` y `Toastify`.
- **Sin fijación de versiones ni SRI**: las etiquetas `<script>` y `<link>` carecen de `integrity` (Subresource Integrity) y dos CDNs no fijan versión, exponiendo la app a cambios incompatibles externos.
- **Sobrecarga en runtime**: Tailwind Play CDN compila estilos en el navegador en cada carga y está pensado para prototipado, no para producción.
