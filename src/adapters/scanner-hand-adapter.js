/**
 * @module adapters/scanner-hand-adapter
 * Adaptador de entrada de mano por cámara/OCR (Fase 3) que implementa HandInputAdapter,
 * mantiene EstadoSesionEscaner explícito en memoria y se conecta a MesaStore.aplicarEntradaMano.
 */

import { normalizarCarta, validarMano, sanitizarTextoSeguro } from '../domain/index.js';
import { crearControladorCamara } from './camera-controller.js';
import { crearMotorOcrLocal } from './local-ocr-engine.js';
import {
  UMBRAL_CONFIANZA_DEFECTO,
  MARGEN_AMBIGUEDAD_DEFECTO,
  normalizarLecturasEscaner,
  extraerCartasParaFallback,
} from './scanner-normalizer.js';

/**
 * @typedef {
 *   | 'inactivo'
 *   | 'solicitando-permiso'
 *   | 'escaneando'
 *   | 'requiere-confirmacion'
 *   | 'no-disponible'
 *   | 'error'
 *   | 'liberado'
 * } FaseEscaner
 *
 * @typedef {import('./camera-controller.js').CodigoErrorCamara | 'error-ocr'} CodigoErrorEscaner
 */

/**
 * Construye un mensaje de estado claro en español (sanitizado) según la normalización actual.
 * @param {{
 *   candidatos: readonly import('./scanner-normalizer.js').CandidatoCartaValidado[],
 *   excedeTresCartas: boolean,
 *   esCapturaParcial: boolean,
 *   duplicadosColapsados: number,
 *   requiereConfirmacionExplicita: boolean,
 *   vistaPreviaLista: boolean,
 *   advertencia: string | null
 * }} datos
 * @returns {string}
 */
function construirMensajeConfirmacion(datos) {
  if (datos.vistaPreviaLista) {
    return sanitizarTextoSeguro(
      '3/3 cartas reconocidas con alta confianza. Revisá la vista previa y confirmá para evaluar.',
      160
    );
  }

  if (datos.excedeTresCartas) {
    const seleccionadas = datos.candidatos.filter((c) => c.seleccionada).length;
    return sanitizarTextoSeguro(
      `Se detectaron ${datos.candidatos.length} cartas. Elegí exactamente 3 (${seleccionadas}/3) o reescaneá.`,
      160
    );
  }

  if (datos.esCapturaParcial) {
    const base = `Captura parcial: ${datos.candidatos.length}/3 cartas válidas. Reescaneá o pasá al selector manual.`;
    return sanitizarTextoSeguro(datos.advertencia ? `${base} ${datos.advertencia}` : base, 160);
  }

  if (datos.duplicadosColapsados > 0) {
    return sanitizarTextoSeguro(
      'Se detectaron cartas duplicadas en el encuadre. Revisá y confirmá tu mano o reescaneá.',
      160
    );
  }

  if (datos.requiereConfirmacionExplicita) {
    return sanitizarTextoSeguro(
      'Hay cartas con baja confianza o lectura ambigua. Revisá las opciones antes de confirmar.',
      160
    );
  }

  return sanitizarTextoSeguro('Revisá las 3 cartas detectadas y confirmá para evaluar.', 160);
}

/**
 * Crea el adaptador de entrada de mano por escáner cumpliendo HandInputAdapter.
 * @param {{
 *   camera?: ReturnType<typeof crearControladorCamara>,
 *   cameraDeps?: Parameters<typeof crearControladorCamara>[0],
 *   ocrEngine?: ReturnType<typeof crearMotorOcrLocal>,
 *   ocrDeps?: Parameters<typeof crearMotorOcrLocal>[0],
 *   umbralConfianza?: number,
 *   margenAmbiguedad?: number
 * }} [deps]
 */
export function crearAdaptadorEscaner(deps = {}) {
  const umbralConfianza =
    typeof deps.umbralConfianza === 'number' &&
    Number.isFinite(deps.umbralConfianza) &&
    deps.umbralConfianza >= 0 &&
    deps.umbralConfianza <= 1
      ? deps.umbralConfianza
      : UMBRAL_CONFIANZA_DEFECTO;

  const margenAmbiguedad =
    typeof deps.margenAmbiguedad === 'number' &&
    Number.isFinite(deps.margenAmbiguedad) &&
    deps.margenAmbiguedad >= 0 &&
    deps.margenAmbiguedad <= 1
      ? deps.margenAmbiguedad
      : MARGEN_AMBIGUEDAD_DEFECTO;

  const ocrEngine = deps.ocrEngine ?? crearMotorOcrLocal(deps.ocrDeps);

  /** @type {FaseEscaner} */
  let fase = 'inactivo';
  /** @type {boolean} */
  let camaraActiva = false;
  /** @type {readonly import('./scanner-normalizer.js').CandidatoCartaValidado[]} */
  let candidatos = Object.freeze([]);
  /** @type {readonly import('./scanner-normalizer.js').MotivoRevision[]} */
  let motivosRevision = Object.freeze([]);
  let descartadasInvalidas = 0;
  let duplicadosColapsados = 0;
  let excedeTresCartas = false;
  let esCapturaParcial = false;
  let requiereConfirmacionExplicita = false;
  let vistaPreviaLista = false;
  let mensajeEstado = sanitizarTextoSeguro(
    'Pulsá Activar cámara para escanear tus 3 cartas o elegí manualmente.',
    160
  );
  /** @type {CodigoErrorEscaner | null} */
  let codigoError = null;
  /** @type {((res: Readonly<{ origen: 'scanner' | 'scanner-fallback', cartas: readonly Readonly<{ numero: number, palo: import('../domain/deck.js').Palo }>[], completa: boolean }>) => void) | null} */
  let onResultadoCallback = null;

  /** @type {Set<(estado: ReturnType<typeof construirEstado>) => void>} */
  const listeners = new Set();

  const camera =
    deps.camera ??
    crearControladorCamara({
      ...(deps.cameraDeps ?? {}),
      onTrackEnded(detalle) {
        camaraActiva = false;
        fase = 'error';
        codigoError = detalle.codigo;
        mensajeEstado = sanitizarTextoSeguro(detalle.mensaje, 160);
        notificar();
      },
    });

  function disponible() {
    return Boolean(camera.estaDisponible() && ocrEngine.disponible());
  }

  function construirEstado() {
    return Object.freeze({
      fase,
      camaraDisponible: Boolean(camera.estaDisponible()),
      camaraActiva,
      candidatos,
      cartasValidasParaFallback: extraerCartasParaFallback(candidatos),
      motivosRevision,
      descartadasInvalidas,
      duplicadosColapsados,
      excedeTresCartas,
      esCapturaParcial,
      requiereConfirmacionExplicita,
      vistaPreviaLista,
      umbralConfianza,
      mensajeEstado,
      codigoError,
    });
  }

  let estadoActual = construirEstado();

  function notificar() {
    estadoActual = construirEstado();
    for (const listener of listeners) {
      listener(estadoActual);
    }
  }

  function obtenerEstado() {
    return estadoActual;
  }

  /**
   * @param {(estado: ReturnType<typeof construirEstado>) => void} listener
   * @returns {() => void}
   */
  function suscribir(listener) {
    if (typeof listener !== 'function') {
      throw new TypeError('El listener de suscripción debe ser una función.');
    }
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function limpiarEstadoLectura() {
    candidatos = Object.freeze([]);
    motivosRevision = Object.freeze([]);
    descartadasInvalidas = 0;
    duplicadosColapsados = 0;
    excedeTresCartas = false;
    esCapturaParcial = false;
    requiereConfirmacionExplicita = false;
    vistaPreviaLista = false;
  }

  function recalcularDerivadosConfirmacion(advertencia = null) {
    excedeTresCartas = candidatos.length > 3;
    esCapturaParcial = candidatos.length < 3;

    /** @type {Set<import('./scanner-normalizer.js').MotivoRevision>} */
    const motivosSet = new Set();
    for (const c of candidatos) {
      for (const m of c.motivos) {
        motivosSet.add(m);
      }
    }
    if (duplicadosColapsados > 0) {
      motivosSet.add('duplicado-detectado');
    }
    if (excedeTresCartas) {
      motivosSet.add('mas-de-tres-cartas');
    }
    if (esCapturaParcial) {
      motivosSet.add('captura-parcial');
    }
    if (descartadasInvalidas > 0) {
      motivosSet.add('lecturas-invalidas-descartadas');
    }

    motivosRevision = Object.freeze([...motivosSet]);
    requiereConfirmacionExplicita =
      esCapturaParcial ||
      excedeTresCartas ||
      duplicadosColapsados > 0 ||
      candidatos.some((c) => c.requiereRevision);
    vistaPreviaLista = candidatos.length === 3 && !requiereConfirmacionExplicita;

    mensajeEstado = construirMensajeConfirmacion({
      candidatos,
      excedeTresCartas,
      esCapturaParcial,
      duplicadosColapsados,
      requiereConfirmacionExplicita,
      vistaPreviaLista,
      advertencia,
    });
  }

  /**
   * Registra el callback hacia MesaStore.aplicarEntradaMano sin abrir la cámara automáticamente.
   * @param {(res: Readonly<{ origen: 'scanner' | 'scanner-fallback', cartas: readonly Readonly<{ numero: number, palo: import('../domain/deck.js').Palo }>[], completa: boolean }>) => void} onResultado
   */
  function iniciar(onResultado) {
    onResultadoCallback = typeof onResultado === 'function' ? onResultado : null;
    limpiarEstadoLectura();
    codigoError = null;
    camaraActiva = Boolean(camera.estaActiva());

    if (!disponible()) {
      fase = 'no-disponible';
      codigoError = 'sin-soporte';
      mensajeEstado = sanitizarTextoSeguro(
        'La cámara o el motor local no están disponibles en este entorno. Usá el selector manual.',
        160
      );
    } else {
      fase = 'inactivo';
      mensajeEstado = sanitizarTextoSeguro(
        'Pulsá Activar cámara para escanear tus 3 cartas o elegí manualmente.',
        160
      );
    }

    notificar();
  }

  /**
   * Libera la cámara de forma síncrona e idempotente, limpia el callback y pasa a 'liberado'.
   */
  function detener() {
    camera.detener();
    onResultadoCallback = null;
    camaraActiva = false;
    fase = 'liberado';
    mensajeEstado = sanitizarTextoSeguro('Escáner detenido y cámara liberada.', 160);
    notificar();
  }

  /**
   * Solicita permiso e inicia la cámara únicamente tras acción explícita del usuario.
   */
  async function activarCamara() {
    if (!disponible()) {
      fase = 'no-disponible';
      camaraActiva = false;
      codigoError = 'sin-soporte';
      mensajeEstado = sanitizarTextoSeguro(
        'Tu navegador o dispositivo no soporta acceso a cámara. Elegí tus cartas manualmente.',
        160
      );
      notificar();
      return Object.freeze({ ok: false, codigo: /** @type {const} */ ('sin-soporte') });
    }

    fase = 'solicitando-permiso';
    codigoError = null;
    mensajeEstado = sanitizarTextoSeguro('Solicitando permiso de cámara...', 160);
    notificar();

    const resultado = await camera.iniciar();

    // Si durante la espera se invocó detener() o activarFallbackManual(), asegurar liberación.
    if (fase === 'liberado') {
      camera.detener();
      camaraActiva = false;
      return Object.freeze({ ok: false, codigo: /** @type {const} */ ('error-hardware') });
    }

    if (!resultado.ok) {
      camaraActiva = false;
      fase = 'error';
      codigoError = resultado.codigo;
      mensajeEstado = sanitizarTextoSeguro(resultado.mensaje, 160);
      notificar();
      return Object.freeze({ ok: false, codigo: resultado.codigo });
    }

    camaraActiva = Boolean(camera.estaActiva());
    fase = 'escaneando';
    codigoError = null;
    mensajeEstado = sanitizarTextoSeguro('Cámara activa. Enfocá tus 3 cartas y capturá.', 160);
    notificar();
    return Object.freeze({ ok: true });
  }

  /**
   * Procesa un CuadroCamara con OcrEnginePort y normaliza contra MAZO_40.
   * Nunca avanza automáticamente sin confirmación explícita del usuario.
   * @param {import('./camera-controller.js').CuadroCamara} cuadro
   */
  async function procesarCuadro(cuadro) {
    let resultadoCrudo;
    try {
      resultadoCrudo = await ocrEngine.reconocerCuadro(cuadro);
    } catch {
      limpiarEstadoLectura();
      codigoError = 'error-ocr';
      fase = 'requiere-confirmacion';
      esCapturaParcial = true;
      requiereConfirmacionExplicita = true;
      motivosRevision = Object.freeze(['captura-parcial']);
      mensajeEstado = sanitizarTextoSeguro(
        'No se pudo analizar la captura. Reescaneá o elegí tus cartas manualmente.',
        160
      );
      notificar();
      return obtenerEstado();
    }

    const normalizado = normalizarLecturasEscaner(resultadoCrudo, {
      umbralConfianza,
      margenAmbiguedad,
    });

    candidatos = normalizado.candidatos;
    descartadasInvalidas = normalizado.descartadasInvalidas;
    duplicadosColapsados = normalizado.duplicadosColapsados;
    excedeTresCartas = normalizado.excedeTresCartas;
    esCapturaParcial = normalizado.esCapturaParcial;
    requiereConfirmacionExplicita = normalizado.requiereConfirmacionExplicita;
    motivosRevision = normalizado.motivosGlobales;
    vistaPreviaLista = normalizado.vistaPreviaLista;
    codigoError = null;
    fase = 'requiere-confirmacion';
    mensajeEstado = construirMensajeConfirmacion({
      candidatos,
      excedeTresCartas,
      esCapturaParcial,
      duplicadosColapsados,
      requiereConfirmacionExplicita,
      vistaPreviaLista,
      advertencia: normalizado.advertencia,
    });

    notificar();
    return obtenerEstado();
  }

  /**
   * Reemplaza un candidato ambiguo o dudoso por una carta válida de MAZO_40 sin permitir duplicados.
   * @param {number} indiceCandidato
   * @param {{ numero: number, palo: import('../domain/deck.js').Palo }} cartaInput
   * @returns {boolean}
   */
  function seleccionarAlternativa(indiceCandidato, cartaInput) {
    if (
      !Number.isInteger(indiceCandidato) ||
      indiceCandidato < 0 ||
      indiceCandidato >= candidatos.length
    ) {
      return false;
    }

    let nuevaCarta;
    try {
      nuevaCarta = normalizarCarta(cartaInput);
    } catch {
      return false;
    }

    const duplicada = candidatos.some(
      (c, idx) => idx !== indiceCandidato && c.carta.id === nuevaCarta.id
    );
    if (duplicada) {
      return false;
    }

    const anterior = candidatos[indiceCandidato];
    const actualizado = Object.freeze({
      carta: nuevaCarta,
      cartaInput: Object.freeze({ numero: nuevaCarta.numero, palo: nuevaCarta.palo }),
      confianza: 1,
      requiereRevision: false,
      esAmbigua: false,
      alternativasValidas: Object.freeze([]),
      motivos: Object.freeze([]),
      seleccionada: anterior.seleccionada,
      textoCrudo: anterior.textoCrudo,
    });

    const siguiente = [...candidatos];
    siguiente[indiceCandidato] = actualizado;
    candidatos = Object.freeze(siguiente);
    recalcularDerivadosConfirmacion();
    notificar();
    return true;
  }

  /**
   * En modo > 3 cartas, alterna la inclusión de un candidato hasta un máximo de 3 seleccionadas.
   * @param {string} cartaId
   * @returns {boolean}
   */
  function alternarSeleccionCandidato(cartaId) {
    const indice = candidatos.findIndex((c) => c.carta.id === cartaId);
    if (indice === -1) {
      return false;
    }

    const objetivo = candidatos[indice];
    if (!objetivo.seleccionada) {
      const seleccionadasActuales = candidatos.filter((c) => c.seleccionada).length;
      if (seleccionadasActuales >= 3) {
        return false;
      }
    }

    const actualizado = Object.freeze({
      ...objetivo,
      seleccionada: !objetivo.seleccionada,
    });

    const siguiente = [...candidatos];
    siguiente[indice] = actualizado;
    candidatos = Object.freeze(siguiente);
    recalcularDerivadosConfirmacion();
    notificar();
    return true;
  }

  /**
   * Descarta un candidato dudoso; si quedan menos de 3, actualiza a captura parcial (0–2).
   * @param {string} cartaId
   * @returns {boolean}
   */
  function descartarCandidato(cartaId) {
    const existe = candidatos.some((c) => c.carta.id === cartaId);
    if (!existe) {
      return false;
    }

    const restantes = candidatos.filter((c) => c.carta.id !== cartaId);
    const ahoraExcede = restantes.length > 3;

    candidatos = Object.freeze(
      restantes.map((c) =>
        ahoraExcede
          ? c
          : Object.freeze({
              ...c,
              seleccionada: true,
            })
      )
    );

    recalcularDerivadosConfirmacion();
    notificar();
    return true;
  }

  /**
   * Limpia la lectura actual y retorna a escaneo (o inactivo si la cámara no está abierta).
   */
  function reescanear() {
    limpiarEstadoLectura();
    codigoError = null;
    camaraActiva = Boolean(camera.estaActiva());

    if (camaraActiva) {
      fase = 'escaneando';
      mensajeEstado = sanitizarTextoSeguro('Listo para volver a capturar tus 3 cartas.', 160);
    } else if (disponible()) {
      fase = 'inactivo';
      mensajeEstado = sanitizarTextoSeguro(
        'Pulsá Activar cámara para volver a escanear o elegí manualmente.',
        160
      );
    } else {
      fase = 'no-disponible';
      codigoError = 'sin-soporte';
      mensajeEstado = sanitizarTextoSeguro(
        'La cámara no está disponible. Elegí tus cartas manualmente.',
        160
      );
    }

    notificar();
  }

  /**
   * Confirma explícitamente 3 cartas válidas únicas, libera cámara de forma síncrona
   * y emite ResultadoEntradaMano ({ origen: 'scanner', cartas, completa: true }).
   */
  function confirmarLectura() {
    const elegidas = excedeTresCartas
      ? candidatos.filter((c) => c.seleccionada)
      : candidatos;

    if (elegidas.length !== 3) {
      const error = excedeTresCartas
        ? 'Seleccioná exactamente 3 cartas para confirmar tu mano.'
        : `Faltan cartas para completar la mano (${elegidas.length}/3).`;
      return Object.freeze({ ok: false, error });
    }

    const cartasInput = Object.freeze(
      elegidas.map((c) => Object.freeze({ numero: c.carta.numero, palo: c.carta.palo }))
    );

    const validacion = validarMano(cartasInput);
    if (!validacion.valida) {
      return Object.freeze({ ok: false, error: validacion.error });
    }

    // Liberación síncrona garantizada ANTES de emitir el resultado hacia MesaStore.
    camera.detener();
    camaraActiva = false;
    fase = 'liberado';
    mensajeEstado = sanitizarTextoSeguro('Mano confirmada y cámara liberada.', 160);

    const resultado = Object.freeze({
      origen: /** @type {const} */ ('scanner'),
      cartas: cartasInput,
      completa: true,
    });

    const cb = onResultadoCallback;
    notificar();

    if (typeof cb === 'function') {
      cb(resultado);
    }

    return Object.freeze({ ok: true, resultado });
  }

  /**
   * Fallback manual en un toque invocable desde cualquier fase.
   * Libera la cámara de forma síncrona ANTES de emitir 0..2 cartas válidas únicas hacia el selector.
   */
  function activarFallbackManual() {
    // 1. Liberación síncrona obligatoria antes de emitir resultado o cambiar de vista.
    camera.detener();
    camaraActiva = false;

    // 2. Precarga defensiva de 0..2 cartas válidas únicas.
    const cartasFallback = extraerCartasParaFallback(candidatos);

    // 3. Transición a estado terminal liberado.
    fase = 'liberado';
    mensajeEstado = sanitizarTextoSeguro('Cámara liberada. Pasando al selector manual.', 160);

    const resultado = Object.freeze({
      origen: /** @type {const} */ ('scanner-fallback'),
      cartas: cartasFallback,
      completa: false,
    });

    const cb = onResultadoCallback;
    notificar();

    // 4. Emisión hacia MesaStore.aplicarEntradaMano.
    if (typeof cb === 'function') {
      cb(resultado);
    }

    return Object.freeze({ ok: true, resultado });
  }

  return Object.freeze({
    tipo: /** @type {const} */ ('scanner'),
    disponible,
    iniciar,
    detener,
    obtenerEstado,
    suscribir,
    activarCamara,
    procesarCuadro,
    seleccionarAlternativa,
    alternarSeleccionCandidato,
    descartarCandidato,
    reescanear,
    confirmarLectura,
    activarFallbackManual,
    vincularVideo: camera.vincularVideo,
    capturarCuadro: camera.capturarCuadro,
  });
}
