/**
 * @module adapters/audio-controller
 * Controlador defensivo de retroalimentación sonora para el anotador.
 * Evita superposiciones, respeta silencio y absorbe rechazos de autoplay (.play()).
 */

/**
 * @typedef {'sumar' | 'restar' | 'deshacer' | 'reiniciar'} EventoAudio
 */

/** @type {Readonly<Record<EventoAudio, string>>} */
export const RUTAS_SONIDO = Object.freeze({
  sumar: '/app/sounds/sumarfosforo.mp3',
  restar: '/app/sounds/quitarfosforo.mp3',
  deshacer: '/app/sounds/bajar.wav',
  reiniciar: '/app/sounds/reset.wav',
});

/**
 * Crea una instancia de audio usando el constructor global Audio si existe.
 * @param {string} src
 */
function crearAudioPorDefecto(src) {
  if (typeof globalThis.Audio === 'function') {
    return new globalThis.Audio(src);
  }
  return null;
}

/**
 * Crea un controlador defensivo de audio para efectos del anotador.
 * @param {{
 *   crearAudio?: (src: string) => { play: () => Promise<void> | void, pause: () => void, currentTime: number } | null
 * }} [deps]
 */
export function crearControladorAudio(deps = {}) {
  const crearAudio = typeof deps.crearAudio === 'function' ? deps.crearAudio : crearAudioPorDefecto;

  /** @type {Map<string, { play: () => Promise<void> | void, pause: () => void, currentTime: number }>} */
  const instancias = new Map();

  function detenerTodo() {
    for (const audio of instancias.values()) {
      try {
        if (typeof audio.pause === 'function') {
          audio.pause();
        }
        audio.currentTime = 0;
      } catch {
        // Degradación silenciosa si el reproductor del navegador no permite reiniciar.
      }
    }
  }

  /**
   * Reproduce un efecto sonoro si no está silenciado, deteniendo cualquier efecto activo.
   * @param {EventoAudio} evento
   * @param {boolean} [silenciado=false]
   * @returns {boolean}
   */
  function reproducir(evento, silenciado = false) {
    if (silenciado === true) {
      return false;
    }

    const src = RUTAS_SONIDO[evento];
    if (!src) {
      return false;
    }

    detenerTodo();

    let audio = instancias.get(evento);
    if (!audio) {
      try {
        audio = crearAudio(src) ?? undefined;
      } catch {
        return false;
      }
      if (!audio) {
        return false;
      }
      instancias.set(evento, audio);
    }

    try {
      audio.currentTime = 0;
      const resultado = audio.play();
      Promise.resolve(resultado).catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  return Object.freeze({
    reproducir,
    detenerTodo,
  });
}
