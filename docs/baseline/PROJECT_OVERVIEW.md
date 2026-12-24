# Project Overview — POVtruco / TUTOTRUCO

> **Estado del documento**: Baseline de auditoría (Fase 1). Basado exclusivamente en el análisis del código fuente presente en el repositorio.

## 1. Resumen ejecutivo

**TUTOTRUCO** (repositorio `POVtruco`, firmado en la interfaz como *Gabriel Mártire©*) es una aplicación web estática 100% *client-side* orientada a asistir a personas con poca experiencia a jugar al truco argentino.

El proyecto reúne dos módulos funcionales:
1. **Asistente de mano de truco**: permite elegir las 3 cartas que tiene el usuario en la mano y consultar:
   - La calificación individual de fuerza de cada carta.
   - A qué cartas del mazo les gana cada una.
   - El cálculo del envido y una recomendación cualitativa.
   - Las señas y dichos tradicionales asociados a cada carta.
2. **Anotador de puntos**: contador de 0 a 30 puntos para dos jugadores/equipos con representación visual de fósforos e indicador de malas y buenas.

## 2. Arquitectura de alto nivel (Confirmado)

- **Tipo de aplicación**: multipágina estática (MPA) en HTML, CSS y JavaScript Vanilla, sin framework de componentes, sin bundler y sin backend.
- **Comunicación entre vistas**: el paso de datos entre el selector de cartas y la pantalla de análisis se realiza exclusivamente mediante `sessionStorage`.
- **Estado actual de navegación**: la navegación principal y la carga de recursos locales se encuentran actualmente rotas debido a la ubicación anómala de la carpeta `pages/` dentro de `app/img/pages/` (ver [CURRENT_STATE.md](./CURRENT_STATE.md)).

```mermaid
flowchart LR
    Index["app/index.html<br/>Portada TUTOTRUCO"] -- "href='./pages/inicio.html'<br/>(ROTO hoy por app/img/pages/)" --> Inicio["app/img/pages/inicio.html<br/>+ app/main.js"]
    Index -. "href='#'<br/>(SIN ENLACE)" .-> Anotador["app/img/pages/anotador.html<br/>+ anotador.js"]
    Inicio -- "sessionStorage: cartas, mazo<br/>window.location = cartasElegidas.html" --> Elegidas["app/img/pages/cartasElegidas.html<br/>+ cartasElegidas.js"]
    Elegidas -- "href='./inicio.html'" --> Inicio
```

## 3. Mapa de documentación baseline

| Documento | Contenido |
| :--- | :--- |
| [CURRENT_STATE.md](./CURRENT_STATE.md) | Estructura actual del repositorio, estado de Git, archivos sin uso y estado de ejecución. |
| [TECH_STACK.md](./TECH_STACK.md) | Lenguajes, CDNs, ausencia de build/backend y mecanismos de persistencia. |
| [FEATURES.md](./FEATURES.md) | Inventario funcional completo (principales, secundarias, incompletas y código muerto). |
| [SCREEN_INVENTORY.md](./SCREEN_INVENTORY.md) | Inventario detallado de las 4 pantallas y su navegación. |
| [GAME_LOGIC.md](./GAME_LOGIC.md) | Análisis exhaustivo de la lógica del truco implementada en el código. |
| [SCOREKEEPER.md](./SCOREKEEPER.md) | Análisis del anotador de puntos y sus limitaciones. |
| [TECHNICAL_AUDIT.md](./TECHNICAL_AUDIT.md) | Problemas técnicos confirmados, riesgos potenciales y prioridades futuras. |

## 4. Preguntas abiertas de producto (Pendiente de definir)

- ¿La migración hacia `app/` responde a una reorganización planificada donde `app/img/pages/` fue un movimiento accidental que debe corregirse a `app/pages/`?
- ¿El asistente debe incluir reglas con **Flor** y consejos estratégicos para cantar Truco/Retruco/Vale Cuatro?
- ¿La aplicación debe funcionar sin conexión a internet (PWA / modo offline)?
