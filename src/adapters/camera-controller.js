/**
 * @module adapters/camera-controller
 * Controlador del ciclo de vida de MediaStream para el escáner de cartas (Fase 3).
 * Solicita cámara solo bajo acción explícita, nunca solicita audio y libera tracks
 * de forma síncrona e idempotente al cancelar, pasar a fallback manual o desmontar.
 */

import { sanitizarTextoSeguro } from '../domain/index.js';

/**
 * @typedef {'sin-soporte' | 'permiso-denegado' | 'sin-camara' | 'camara-ocupada' | 'error-hardware'} CodigoErrorCamara
 *
 * @typedef {Readonly<{
 *   width: number,
 *   height: number,
 *   data: Uint8ClampedArray,
 *   capturadoEn?: number
 * }>} CuadroCamara
 *
 * @typedef {Readonly<{
 *   ok: true,
 *   stream: MediaStream
 * }> | Readonly<{
 *   ok: false,
 *   codigo: CodigoErrorCamara,
 *   mensaje: string
 * }>} ResultadoInicioCamara
 */

/**
 * Mapea cualquier error de getUserMedia / hardware a un código tipado y mensaje seguro en español.
 * @param {unknown} err
 * @returns {Readonly<{ codigo: CodigoErrorCamara, mensaje: string }>}
 */
export function mapearErrorCamara(err) {
  const nombre = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';

  if (nombre === 'NotAllowedError' || nombre === 'PermissionDeniedError') {
    return Object.freeze({
      codigo: /** @type {const} */ ('permiso-denegado'),
      mensaje: sanitizarTextoSeguro(
        'Permiso de cámara denegado. Podés elegir tus cartas manualmente.',
        160
      ),
    });
  }

  if (nombre === 'NotFoundError' || nombre === 'DevicesNotFoundError') {
    return Object.freeze({
      codigo: /** @type {const} */ ('sin-camara'),
      mensaje: sanitizarTextoSeguro(
        'No se detectó una cámara disponible en el dispositivo.',
        160
      ),
    });
  }

  if (nombre === 'NotReadableError' || nombre === 'TrackStartError') {
    return Object.freeze({
      codigo: /** @type {const} */ ('camara-ocupada'),
      mensaje: sanitizarTextoSeguro(
        'La cámara está ocupada por otra aplicación o no se puede iniciar.',
        160
      ),
    });
  }

  return Object.freeze({
    codigo: /** @type {const} */ ('error-hardware'),
    mensaje: sanitizarTextoSeguro(
      'No se pudo acceder a la cámara por un error del dispositivo.',
      160
    ),
  });
}

/**
 * Detiene síncronamente todos los tracks de un MediaStream.
 * @param {any} stream
 */
function detenerTracksStream(stream) {
  if (!stream || typeof stream.getTracks !== 'function') {
    return;
  }
  const tracks = stream.getTracks();
  if (!Array.isArray(tracks)) {
    return;
  }
  for (const track of tracks) {
    if (track && typeof track.stop === 'function') {
      try {
        track.stop();
      } catch {
        // Ignorar errores de hardware al liberar tracks ya detenidos.
      }
    }
  }
}

/**
 * Crea un controlador de cámara inyectable y 100% testeable en Node.js sin DOM real.
 * @param {{
 *   mediaDevices?: { getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream> } | null,
 *   createCanvas?: () => any,
 *   onTrackEnded?: (detalle: Readonly<{ codigo: CodigoErrorCamara, mensaje: string }>) => void,
 *   now?: () => number
 * }} [deps]
 */
export function crearControladorCamara(deps = {}) {
  const tieneMediaDevicesInyectado = Object.prototype.hasOwnProperty.call(deps, 'mediaDevices');
  const mediaDevices = tieneMediaDevicesInyectado
    ? deps.mediaDevices
    : (globalThis?.navigator?.mediaDevices ?? null);

  const createCanvas =
    typeof deps.createCanvas === 'function'
      ? deps.createCanvas
      : () => globalThis?.document?.createElement?.('canvas') ?? null;

  const onTrackEnded = typeof deps.onTrackEnded === 'function' ? deps.onTrackEnded : null;
  const now = typeof deps.now === 'function' ? deps.now : () => Date.now();

  /** @type {any} */
  let streamActual = null;
  /** @type {any} */
  let videoVinculado = null;
  /** @type {Array<{ track: any, handler: () => void }>} */
  let listenersEnded = [];
  let solicitudActualId = 0;

  function limpiarListenersEnded() {
    for (const item of listenersEnded) {
      if (item.track && typeof item.track.removeEventListener === 'function') {
        try {
          item.track.removeEventListener('ended', item.handler);
        } catch {
          // Ignorar errores al desvincular listener.
        }
      }
    }
    listenersEnded = [];
  }

  function limpiarVideoVinculado(videoEl) {
    if (!videoEl || typeof videoEl !== 'object') {
      return;
    }
    const teniaStream = videoEl.srcObject !== null && videoEl.srcObject !== undefined;
    try {
      videoEl.srcObject = null;
    } catch {
      // Ignorar en entornos stub de solo lectura.
    }
    if (teniaStream && typeof videoEl.pause === 'function') {
      try {
        videoEl.pause();
      } catch {
        // Ignorar errores de pausa en video no reproducido.
      }
    }
  }

  function estaDisponible() {
    return Boolean(mediaDevices && typeof mediaDevices.getUserMedia === 'function');
  }

  function estaActiva() {
    if (!streamActual || typeof streamActual.getTracks !== 'function') {
      return false;
    }
    const tracks = streamActual.getTracks();
    if (!Array.isArray(tracks) || tracks.length === 0) {
      return false;
    }
    return tracks.some((t) => t && t.readyState !== 'ended');
  }

  /**
   * Libera inmediatamente y de forma síncrona todos los tracks del MediaStream y limpia el <video>.
   * Es idempotente y cancela cualquier solicitud getUserMedia en curso.
   */
  function detener() {
    solicitudActualId += 1;
    limpiarListenersEnded();

    if (streamActual) {
      const streamADetener = streamActual;
      streamActual = null;
      detenerTracksStream(streamADetener);
    }

    if (videoVinculado) {
      limpiarVideoVinculado(videoVinculado);
    }
  }

  /**
   * Vincula o desvincula un elemento <video> al stream actual.
   * @param {any} videoEl
   */
  function vincularVideo(videoEl) {
    if (videoVinculado && videoVinculado !== videoEl) {
      limpiarVideoVinculado(videoVinculado);
    }
    videoVinculado = videoEl ?? null;
    if (videoVinculado && streamActual) {
      videoVinculado.srcObject = streamActual;
    }
  }

  /**
   * Solicita permiso y abre la cámara bajo acción explícita del usuario.
   * Nunca solicita audio (audio: false).
   * @param {{ facingMode?: 'environment' | 'user' }} [opciones]
   * @returns {Promise<ResultadoInicioCamara>}
   */
  async function iniciar(opciones = {}) {
    if (!estaDisponible()) {
      return Object.freeze({
        ok: false,
        codigo: /** @type {const} */ ('sin-soporte'),
        mensaje: sanitizarTextoSeguro(
          'Tu navegador o dispositivo no soporta acceso a cámara.',
          160
        ),
      });
    }

    detener();
    const idEstaSolicitud = solicitudActualId;

    const facingMode = opciones?.facingMode === 'user' ? 'user' : 'environment';
    const constraints = {
      video: { facingMode: { ideal: facingMode } },
      audio: false,
    };

    try {
      const stream = await mediaDevices.getUserMedia(constraints);

      // Si detener() fue invocado mientras getUserMedia estaba pendiente, liberar de inmediato.
      if (idEstaSolicitud !== solicitudActualId) {
        detenerTracksStream(stream);
        return Object.freeze({
          ok: false,
          codigo: /** @type {const} */ ('error-hardware'),
          mensaje: sanitizarTextoSeguro('Solicitud de cámara cancelada.', 160),
        });
      }

      streamActual = stream;

      if (typeof stream?.getTracks === 'function') {
        const tracks = stream.getTracks();
        if (Array.isArray(tracks)) {
          for (const track of tracks) {
            if (track && typeof track.addEventListener === 'function') {
              const handler = () => {
                if (streamActual !== stream) {
                  return;
                }
                detener();
                if (onTrackEnded) {
                  onTrackEnded(
                    Object.freeze({
                      codigo: /** @type {const} */ ('error-hardware'),
                      mensaje: sanitizarTextoSeguro(
                        'Se perdió la conexión con la cámara. Podés reintentar o elegir manualmente.',
                        160
                      ),
                    })
                  );
                }
              };
              track.addEventListener('ended', handler);
              listenersEnded.push({ track, handler });
            }
          }
        }
      }

      if (videoVinculado) {
        videoVinculado.srcObject = streamActual;
      }

      return Object.freeze({
        ok: true,
        stream: streamActual,
      });
    } catch (err) {
      if (idEstaSolicitud === solicitudActualId) {
        detener();
      }
      const mapped = mapearErrorCamara(err);
      return Object.freeze({
        ok: false,
        codigo: mapped.codigo,
        mensaje: mapped.mensaje,
      });
    }
  }

  /**
   * Captura un cuadro RGBA local desde el elemento <video> sobre un <canvas> 2D.
   * @param {any} [videoEl]
   * @param {any} [canvasEl]
   * @returns {CuadroCamara | null}
   */
  function capturarCuadro(videoEl, canvasEl) {
    const objetivoVideo = videoEl ?? videoVinculado;
    if (!objetivoVideo || typeof objetivoVideo !== 'object') {
      return null;
    }

    const width = Math.trunc(Number(objetivoVideo.videoWidth || objetivoVideo.width || 0));
    const height = Math.trunc(Number(objetivoVideo.videoHeight || objetivoVideo.height || 0));

    if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
      return null;
    }

    const canvas = canvasEl ?? createCanvas();
    if (!canvas || typeof canvas.getContext !== 'function') {
      return null;
    }

    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx || typeof ctx.drawImage !== 'function' || typeof ctx.getImageData !== 'function') {
      return null;
    }

    try {
      ctx.drawImage(objetivoVideo, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      if (
        !imageData ||
        !(imageData.data instanceof Uint8ClampedArray) ||
        imageData.data.length !== width * height * 4
      ) {
        return null;
      }

      return Object.freeze({
        width,
        height,
        data: imageData.data,
        capturadoEn: now(),
      });
    } catch {
      return null;
    }
  }

  return Object.freeze({
    estaDisponible,
    estaActiva,
    iniciar,
    detener,
    vincularVideo,
    capturarCuadro,
  });
}
