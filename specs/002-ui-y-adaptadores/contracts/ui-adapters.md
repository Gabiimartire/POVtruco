# Contract: Adaptadores de UI y Conexión con `src/domain/index.js`

**Feature**: `002-ui-y-adaptadores`  
**Date**: 2026-12-25  
**SSOT de Dominio**: `src/domain/index.js` (34 exportaciones puras)

---

## 1. Mapa de Integración de las 34 Exportaciones de `src/domain/index.js`

Toda la lógica de reglas y validación de persistencia entra a la UI a través de `src/adapters/`, importando únicamente desde `../domain/index.js`:

| Módulo origen | Exportaciones (34 total) | Adaptador / Uso en Fase 2 |
|---|---|---|
| `deck.js` (8) | `PALOS`, `NUMEROS_VALIDOS`, `MAZO_40`, `crearMazo`, `esPaloValido`, `esNumeroValido`, `obtenerCarta`, `normalizarCarta` | `manual-hand-adapter.js` y `selector-view.js` construyen la grilla de 40 cartas agrupada por `PALOS` y `NUMEROS_VALIDOS`, resuelven cada selección con `obtenerCarta` / `normalizarCarta` y validan entradas con `esPaloValido` / `esNumeroValido`. `MAZO_40` y `crearMazo` alimentan el catálogo sin duplicar datos. |
| `hierarchy.js` (3) | `obtenerPesoCarta`, `compararCartas`, `consultarAQueMata` | `presentation-formatter.js` usa `obtenerPesoCarta` para etiquetas de nivel `0`–`13` y consume `evaluacion.comparaciones` (generadas por `consultarAQueMata`) para listar `mata`, `empata` y `pierde`; `compararCartas` disponible para comparaciones puntuales y pruebas de contrato. |
| `envido.js` (2) | `obtenerValorEnvidoCarta`, `calcularEnvido` | `presentation-formatter.js` muestra el valor nominal individual de envido si corresponde (`obtenerValorEnvidoCarta`) y el resultado exacto sin Flor provisto por `evaluacion.envido` (`calcularEnvido`). |
| `hand.js` (3) | `validarMano`, `crearMano`, `evaluarMano` | `mesa-store.js` y `manual-hand-adapter.js` validan toda mano completa con `validarMano` / `crearMano` y producen `EvaluacionMano` con `evaluarMano` sin mutar la selección original. |
| `scoreboard.js` (11) | `PUNTAJE_MINIMO`, `PUNTAJE_LIMITE_MALAS`, `PUNTAJE_INICIO_BUENAS`, `PUNTAJE_MAXIMO`, `EQUIPOS`, `clasificarZona`, `crearAnotador`, `sumarPuntos`, `restarPuntos`, `deshacer`, `reiniciarAnotador` | `mesa-store.js` gestiona todo el ciclo de vida del anotador (`crearAnotador`, `sumarPuntos`, `restarPuntos`, `deshacer`, `reiniciarAnotador`), mientras `presentation-formatter.js` usa las constantes (`0`, `15`, `16`, `30`, `EQUIPOS`) y `clasificarZona` para etiquetas accesibles y límites de botones. |
| `storage.js` (7) | `sanitizarTextoSeguro`, `serializarMano`, `deserializarMano`, `serializarAnotador`, `deserializarAnotador`, `cargarDesdeStorage`, `guardarEnStorage` | `session-storage-adapter.js` usa las 6 funciones de serialización/carga/guardado sobre `sessionStorage`; `presentation-formatter.js` y `dom.js` usan `sanitizarTextoSeguro` en avisos y etiquetas externas. |

---

## 2. Contratos de Adaptadores (`src/adapters/`)

### 2.1 `src/adapters/session-storage-adapter.js`

```js
export const CLAVE_MANO = 'povtruco:v1:mano';
export const CLAVE_ANOTADOR = 'povtruco:v1:anotador';

/**
 * Crea un adaptador defensivo sobre un proveedor Web Storage (por defecto sessionStorage).
 * Nunca lanza excepciones ante storage bloqueado, ausente, lleno o corrupto.
 * @param {Storage | { getItem: Function, setItem: Function, removeItem?: Function } | null} [storage]
 */
export function crearAdaptadorPersistencia(storage) {
  return {
    cargarMano(),           // -> Mano | null (vía cargarDesdeStorage + deserializarMano)
    guardarMano(mano),      // -> boolean (vía guardarEnStorage + serializarMano)
    limpiarMano(),          // -> boolean (removeItem en try/catch)
    cargarAnotador(),       // -> EstadoAnotador (vía cargarDesdeStorage + deserializarAnotador, fallback crearAnotador())
    guardarAnotador(estado) // -> boolean (vía guardarEnStorage + serializarAnotador)
  };
}
```

### 2.2 `src/adapters/mesa-store.js`

Estado explícito en memoria con patrón observable (`subscribe(listener)`), 100% testeable en Node.js sin DOM:

```js
/**
 * @param {{ persistencia?: ReturnType<typeof crearAdaptadorPersistencia>, audio?: ReturnType<typeof crearControladorAudio> }} [deps]
 */
export function crearMesaStore(deps) {
  return {
    obtenerEstado(),                     // -> EstadoMesaUI congelado
    suscribir(listener),                 // -> () => void (unsubscribe)
    navegarA(vista),                     // 'selector' | 'evaluacion' | 'anotador'
    alternarCartaSeleccion(numero, palo),// agrega/quita en seleccionEnCurso (0..3, sin duplicados)
    limpiarMano(),                       // vacía seleccionEnCurso, manoConfirmada, evaluacion y storage
    confirmarMano(cartasOpcionales),     // acepta Mano/CartaInput[] (manual o futuro escáner) -> { ok, error? }
    inspeccionarCarta(cartaId),          // cambia la carta activa en "a qué mata"
    sumarAnotador(equipo, cantidad = 1), // delega a sumarPuntos; no-op silencioso en 30
    restarAnotador(equipo, cantidad = 1),// delega a restarPuntos; no-op silencioso en 0
    deshacerAnotador(),                  // delega a deshacer; no-op silencioso si historial vacío
    reiniciarAnotador(),                 // delega a reiniciarAnotador
    alternarSilencioAudio(),             // toggle audioSilenciado
  };
}
```

### 2.3 `src/adapters/manual-hand-adapter.js`

Implementación concreta de Fase 2 del contrato `HandInputAdapter` (ver `scanner-extension-point.md`):

- Expone el catálogo de 40 cartas agrupado por palo (`PALOS` × `NUMEROS_VALIDOS`).
- Valida y emite `ResultadoEntradaMano` (`origen: 'manual'`) hacia `store.confirmarMano(...)`.
- Impide selecciones duplicadas y cuarta carta mediante estado explícito (nunca leyendo el DOM).

### 2.4 `src/adapters/presentation-formatter.js`

Funciones puras de formateo (sin DOM) que producen View Models accesibles e independientes del color:

- `formatearNombreCarta(carta)` → `"1 de Espada"`, `"7 de Oro"`, `"4 de Copa"`, etc.
- `formatearNivelJerarquia(peso)` → descripción legible para cada uno de los 14 niveles (`0` a `13`) + categoría de fuerza textual.
- `construirVistaEvaluacion(evaluacion, cartaInspeccionadaId)` → `ModeloVistaEvaluacion` (garantiza que `mata`, `empata` y `pierde` aparezcan siempre como secciones explícitas, incluyendo vacías en `4` y `1` de espada).
- `construirVistaAnotador(estadoAnotador)` → `ModeloVistaAnotador` (etiqueta textual de zona `Malas (0–15)` / `Buenas (16–30)`, 3 cajas de fósforos `0..5` con `alt` descriptivo, bandera de victoria y estado de habilitación de botones).

### 2.5 `src/adapters/audio-controller.js`

```js
/**
 * Controlador de audio defensivo para efectos del anotador.
 * @param {{ crearAudio?: (src: string) => { play: () => Promise<void> | void, pause: () => void, currentTime: number } }} [deps]
 */
export function crearControladorAudio(deps) {
  return {
    reproducir(evento, silenciado), // evento: 'sumar' | 'restar' | 'deshacer' | 'reiniciar'
    detenerTodo(),
  };
}
```

- Mapea eventos a los archivos locales de `app/sounds/` (`sumarfosforo.mp3`, `quitarfosforo.mp3`, `bajar.wav`, `reset.wav`).
- Antes de reproducir, detiene y reinicia `currentTime = 0` del efecto en curso para evitar superposiciones en ráfagas de clics.
- Envuelve `Promise.resolve(audio.play()).catch(() => {})` para absorber rechazos de autoplay sin errores.
- **Nunca** se invoca ante operaciones no-op (`0`, `30` o undo con historial vacío).

---

## 3. Contratos de Shell y Renderizado Seguro (`src/ui/`)

### 3.1 `src/ui/dom.js` (Renderizado Seguro Anti-XSS)

- Provee `crearElemento(tag, opciones, hijos)` usando exclusivamente `document.createElement`, `textContent`, `setAttribute` (lista segura de atributos no-evento) y `appendChild`.
- Provee `reemplazarContenido(contenedor, nodos)` usando `contenedor.replaceChildren(...nodos)` (o limpieza de nodos hijos), **prohibiendo** `innerHTML`, `outerHTML` e `insertAdjacentHTML`.

### 3.2 `src/ui/app.js` (Punto de Montaje Reversible)

```js
/**
 * Monta la aplicación completa de mesa dentro del contenedor provisto.
 * Diseñada para funcionar hoy como SPA estática y mañana como isla única en Astro.
 * @param {HTMLElement} root
 * @param {{ storage?: Storage | null, audioFactory?: Function, vistaInicial?: string }} [opciones]
 * @returns {{ destruir: () => void, store: ReturnType<typeof crearMesaStore> }}
 */
export function mountMesaApp(root, opciones)
```

- Sincroniza navegación accesible por pestañas (`Selector`, `Evaluación`, `Anotador`) y hash de URL (`#selector`, `#evaluacion`, `#anotador`).
- Ante un acceso directo a `#evaluacion` sin mano confirmada, muestra estado vacío claro con botón directo a `#selector`.
