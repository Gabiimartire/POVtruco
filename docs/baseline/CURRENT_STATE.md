# Current State — Estado Actual del Repositorio

> **Estado del documento**: Baseline de auditoría (Fase 1).

## 1. Estructura física del repositorio (Confirmado)

```text
/home/estudiante/POVtruco
├── AGENTS.md                         # Vacío (0 bytes)
├── README.md                         # Vacío (0 bytes)
├── constitution.md                   # Vacío (0 bytes)
├── .agents/                          # Directorio vacío
├── .specify/                         # Directorio vacío
├── memory/                           # Directorio vacío
├── specs/                            # Directorio vacío
├── docs/
│   ├── architecture/                 # Directorio vacío
│   ├── baseline/                     # Documentación de auditoría Fase 1
│   └── desicions/                    # Directorio vacío (typo: "desicions")
└── app/
    ├── index.html                    # Punto de entrada principal (43 líneas)
    ├── main.js                       # Lógica del mazo y selector (191 líneas)
    ├── style.css                     # Transiciones globales de opacidad (12 líneas)
    ├── sounds/                       # 8 archivos de audio (.wav / .mp3)
    │   ├── bajar.wav
    │   ├── mezclar1.wav              # No referenciado (219 KB)
    │   ├── mezclar2.wav              # No referenciado (109 KB)
    │   ├── quitarfosforo.mp3
    │   ├── reset.wav
    │   ├── subir.wav
    │   ├── sumarfosforo.mp3
    │   └── warning.mp3
    └── img/
        ├── fosforo0.png .. fosforo5.png
        └── pages/                    # Ubicación anómala (esperado: app/pages/)
            ├── inicio.html           # Selector de 3 cartas (42 líneas)
            ├── cartasElegidas.html   # Análisis de mano (37 líneas)
            ├── cartasElegidas.js     # Lógica de jerarquía, envido y señas (321 líneas)
            ├── anotador.html         # Anotador de puntos (41 líneas)
            ├── anotador.js           # Lógica del anotador (125 líneas)
            └── style1.css            # Vacío (1 byte), no enlazado
```

Total de código fuente activo en `app/`: **813 líneas** repartidas en 9 archivos de texto (HTML, CSS y JS).

## 2. Estado de Git y hallazgo crítico de rutas (Confirmado)

- **Rama y último commit**: `master` en commit `1a150bb` (*"Actualizar cartasElegidas.html"*).
- **Diferencia entre `HEAD` y el árbol de trabajo**:
  - En `HEAD`, los 23 archivos de la aplicación estaban en la raíz del repositorio (`index.html`, `main.js`, `style.css`, `img/`, `pages/`, `sounds/`).
  - En el árbol de trabajo actual (sin commitear), esos archivos aparecen eliminados (`D`) de la raíz y movidos bajo `app/` (`?? app/`).
  - El contenido de `app/index.html` coincide exactamente con `HEAD:index.html`.
- **Problema crítico confirmado**: la carpeta `pages/` quedó dentro de `app/img/pages/` en lugar de `app/pages/`. Como el código mantiene las rutas relativas originales:
  - `app/index.html` enlaza a `./pages/inicio.html` → **404**.
  - `inicio.html`, `cartasElegidas.html` y `anotador.html` referencian `../main.js`, `../style.css`, `../img/...` y `../sounds/...`, lo cual resuelve incorrectamente bajo `/img/` → **404**.

## 3. Puntos de entrada (Confirmado)

- **Principal previsto**: `app/index.html`.
- **Secundarios (acceso directo por URL)**:
  - `app/img/pages/inicio.html`
  - `app/img/pages/cartasElegidas.html` (falla con `TypeError` si `sessionStorage` está vacío)
  - `app/img/pages/anotador.html`

## 4. Archivos obsoletos, vacíos o no utilizados (Confirmado)

- `app/img/pages/style1.css`: 1 byte, sin estilos, no referenciado.
- `app/sounds/mezclar1.wav` y `app/sounds/mezclar2.wav`: presentes en disco, sin referencias en JS.
- `AGENTS.md`, `README.md`, `constitution.md`: archivos vacíos (0 bytes).
- Carpetas vacías de documentación/metadatos: `.agents/`, `.specify/`, `memory/`, `specs/`, `docs/architecture/`, `docs/desicions/` (nótese el error tipográfico en el nombre).

## 5. Estado de ejecución y pruebas en navegador (Pendiente de verificar)

- **Ejecutado**: se levantó un servidor HTTP estático de solo lectura (`python3 -m http.server 8080 --directory /home/estudiante/POVtruco/app`) y posteriormente se detuvo.
- **Bloqueo encontrado**: no fue posible automatizar el recorrido en Google Chrome vía Chrome DevTools porque el navegador no tenía habilitada la depuración remota (`ENOENT: /home/estudiante/.config/google-chrome/DevToolsActivePort`).
- **Pendiente de verificar en ejecución real**:
  - Renderizado visual efectivo en escritorio y móvil.
  - Captura de errores de consola en tiempo de ejecución (incluyendo rechazo de promesas de audio).
  - Verificación empírica de contrastes de color y posibles solapamientos en pantallas pequeñas.
