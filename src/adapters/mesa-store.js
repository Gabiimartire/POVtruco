/**
 * @module adapters/mesa-store
 * Store de estado explícito en memoria para la mesa de POVtruco.
 * 100% testeable en Node.js sin DOM y acoplado únicamente a src/domain/index.js.
 */

import {
  obtenerCarta,
  normalizarCarta,
  validarMano,
  evaluarMano,
  sumarPuntos,
  restarPuntos,
  deshacer,
  reiniciarAnotador as reiniciarAnotadorDominio,
  sanitizarTextoSeguro,
} from '../domain/index.js';
import { crearAdaptadorPersistencia } from './session-storage-adapter.js';
import { crearControladorAudio } from './audio-controller.js';

/** @typedef {'selector' | 'evaluacion' | 'anotador'} VistaMesa */

export const VISTAS_MESA = Object.freeze(['selector', 'evaluacion', 'anotador']);
const VISTAS_SET = new Set(VISTAS_MESA);

/**
 * Crea un aviso sanitizado e inmutable o null.
 * @param {'info' | 'alerta' | 'exito'} tipo
 * @param {string} texto
 */
function crearAviso(tipo, texto) {
  const limpio = sanitizarTextoSeguro(texto, 160);
  if (!limpio) {
    return null;
  }
  return Object.freeze({ tipo, texto: limpio });
}

/**
 * Crea el store explícito de estado de mesa con rehidratación defensiva.
 * @param {{
 *   persistencia?: ReturnType<typeof crearAdaptadorPersistencia>,
 *   storage?: Storage | { getItem: Function, setItem: Function, removeItem?: Function } | null,
 *   audio?: ReturnType<typeof crearControladorAudio>,
 *   audioDeps?: Parameters<typeof crearControladorAudio>[0],
 *   vistaInicial?: VistaMesa,
 *   audioSilenciado?: boolean
 * }} [deps]
 */
export function crearMesaStore(deps = {}) {
  const persistencia = deps.persistencia ?? crearAdaptadorPersistencia(deps.storage);
  const audio = deps.audio ?? crearControladorAudio(deps.audioDeps);

  const manoInicial = persistencia.cargarMano();
  const anotadorInicial = persistencia.cargarAnotador();

  /** @type {VistaMesa} */
  let vistaActiva = VISTAS_SET.has(/** @type {VistaMesa} */ (deps.vistaInicial))
    ? /** @type {VistaMesa} */ (deps.vistaInicial)
    : 'selector';

  /** @type {readonly import('../domain/deck.js').Carta[]} */
  let seleccionEnCurso = manoInicial ? Object.freeze([...manoInicial]) : Object.freeze([]);
  /** @type {import('../domain/hand.js').Mano | null} */
  let manoConfirmada = manoInicial;
  /** @type {import('../domain/hand.js').EvaluacionMano | null} */
  let evaluacion = manoInicial ? evaluarMano(manoInicial) : null;
  /** @type {string | null} */
  let cartaInspeccionadaId = manoInicial ? manoInicial[0].id : null;
  /** @type {import('../domain/scoreboard.js').EstadoAnotador} */
  let anotador = anotadorInicial;
  /** @type {Readonly<{ tipo: 'info' | 'alerta' | 'exito', texto: string }> | null} */
  let aviso = null;
  /** @type {boolean} */
  let audioSilenciado = Boolean(deps.audioSilenciado);

  /** @type {Set<(estado: ReturnType<typeof construirEstado>) => void>} */
  const listeners = new Set();

  function construirEstado() {
    return Object.freeze({
      vistaActiva,
      seleccionEnCurso,
      manoConfirmada,
      evaluacion,
      cartaInspeccionadaId,
      anotador,
      aviso,
      audioSilenciado,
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

  /**
   * Cambia la vista activa ('selector' | 'evaluacion' | 'anotador').
   * @param {VistaMesa} vista
   * @returns {boolean}
   */
  function navegarA(vista) {
    if (!VISTAS_SET.has(vista)) {
      return false;
    }
    if (vistaActiva === vista) {
      return true;
    }
    vistaActiva = vista;
    aviso = null;
    notificar();
    return true;
  }

  /**
   * Agrega o quita una carta en seleccionEnCurso (0..3, sin duplicados).
   * @param {number} numero
   * @param {import('../domain/deck.js').Palo} palo
   */
  function alternarCartaSeleccion(numero, palo) {
    let carta;
    try {
      carta = obtenerCarta(numero, palo);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Carta inválida.';
      aviso = crearAviso('alerta', msg);
      notificar();
      return Object.freeze({ ok: false, motivo: 'carta-invalida', error: msg });
    }

    const existe = seleccionEnCurso.some((c) => c.id === carta.id);
    if (existe) {
      seleccionEnCurso = Object.freeze(seleccionEnCurso.filter((c) => c.id !== carta.id));
      aviso = null;
      notificar();
      return Object.freeze({ ok: true, accion: 'removida', carta });
    }

    if (seleccionEnCurso.length >= 3) {
      aviso = crearAviso('alerta', 'Ya elegiste 3 cartas');
      notificar();
      return Object.freeze({ ok: false, motivo: 'mano-completa' });
    }

    seleccionEnCurso = Object.freeze([...seleccionEnCurso, carta]);
    aviso = null;
    notificar();
    return Object.freeze({ ok: true, accion: 'agregada', carta });
  }

  /**
   * Limpia la mano seleccionada, la evaluación actual y la clave en sessionStorage.
   */
  function limpiarMano() {
    seleccionEnCurso = Object.freeze([]);
    manoConfirmada = null;
    evaluacion = null;
    cartaInspeccionadaId = null;
    aviso = crearAviso('info', 'Selección de mano limpiada.');
    persistencia.limpiarMano();
    notificar();
  }

  /**
   * Valida y confirma una mano de 3 cartas (desde selección manual o adaptador externo).
   * @param {readonly (import('../domain/deck.js').Carta | import('../domain/deck.js').CartaInput)[]} [cartasOpcionales]
   */
  function confirmarMano(cartasOpcionales) {
    const entrada = cartasOpcionales !== undefined ? cartasOpcionales : seleccionEnCurso;
    const validacion = validarMano(entrada);

    if (!validacion.valida) {
      vistaActiva = 'selector';
      aviso = crearAviso('alerta', validacion.error);
      notificar();
      return Object.freeze({ ok: false, error: validacion.error });
    }

    manoConfirmada = validacion.mano;
    seleccionEnCurso = Object.freeze([...validacion.mano]);
    evaluacion = evaluarMano(validacion.mano);
    cartaInspeccionadaId = validacion.mano[0].id;
    vistaActiva = 'evaluacion';
    aviso = crearAviso('exito', 'Mano evaluada.');
    persistencia.guardarMano(validacion.mano);
    notificar();

    return Object.freeze({ ok: true, evaluacion });
  }

  /**
   * Punto de entrada unificado para ResultadoEntradaMano (manual, scanner o scanner-fallback).
   * @param {Readonly<{ origen: 'manual' | 'scanner' | 'scanner-fallback', cartas: readonly unknown[], completa: boolean }>} resultado
   */
  function aplicarEntradaMano(resultado) {
    if (!resultado || typeof resultado !== 'object') {
      aviso = crearAviso('alerta', 'Resultado de entrada de mano inválido.');
      vistaActiva = 'selector';
      notificar();
      return Object.freeze({ ok: false, error: 'Resultado de entrada de mano inválido.' });
    }

    if (resultado.origen === 'scanner-fallback' || resultado.completa === false) {
      /** @type {import('../domain/deck.js').Carta[]} */
      const precargadas = [];
      const vistos = new Set();

      if (Array.isArray(resultado.cartas)) {
        for (const candidata of resultado.cartas) {
          if (precargadas.length >= 2) {
            break;
          }
          try {
            const canonica = normalizarCarta(candidata);
            if (!vistos.has(canonica.id)) {
              vistos.add(canonica.id);
              precargadas.push(canonica);
            }
          } catch {
            // Descartar cartas inválidas en fallback manual.
          }
        }
      }

      seleccionEnCurso = Object.freeze(precargadas);
      vistaActiva = 'selector';
      aviso = crearAviso(
        'info',
        precargadas.length > 0
          ? `Se precargaron ${precargadas.length} cartas. Completá tu mano manualmente.`
          : 'Completá tu mano manualmente.'
      );
      notificar();
      return Object.freeze({ ok: true, fallback: true, seleccion: seleccionEnCurso });
    }

    return confirmarMano(/** @type {any} */ (resultado.cartas));
  }

  /**
   * Cambia la carta activa en "a qué mata" sin recomputar reglas.
   * @param {string} cartaId
   * @returns {boolean}
   */
  function inspeccionarCarta(cartaId) {
    if (!manoConfirmada || !manoConfirmada.some((c) => c.id === cartaId)) {
      return false;
    }
    if (cartaInspeccionadaId === cartaId) {
      return true;
    }
    cartaInspeccionadaId = cartaId;
    notificar();
    return true;
  }

  /**
   * Suma puntos a un equipo; no-op silencioso en 30 (sin persistir ni emitir audio).
   * @param {import('../domain/scoreboard.js').EquipoId} equipo
   * @param {number} [cantidad=1]
   * @returns {boolean}
   */
  function sumarAnotador(equipo, cantidad = 1) {
    const nuevo = sumarPuntos(anotador, equipo, cantidad);
    if (nuevo === anotador) {
      return false;
    }
    anotador = nuevo;
    aviso = null;
    persistencia.guardarAnotador(anotador);
    audio.reproducir('sumar', audioSilenciado);
    notificar();
    return true;
  }

  /**
   * Resta puntos a un equipo; no-op silencioso en 0 (sin persistir ni emitir audio).
   * @param {import('../domain/scoreboard.js').EquipoId} equipo
   * @param {number} [cantidad=1]
   * @returns {boolean}
   */
  function restarAnotador(equipo, cantidad = 1) {
    const nuevo = restarPuntos(anotador, equipo, cantidad);
    if (nuevo === anotador) {
      return false;
    }
    anotador = nuevo;
    aviso = null;
    persistencia.guardarAnotador(anotador);
    audio.reproducir('restar', audioSilenciado);
    notificar();
    return true;
  }

  /**
   * Deshace el último cambio efectivo; no-op silencioso si el historial está vacío.
   * @returns {boolean}
   */
  function deshacerAnotador() {
    const nuevo = deshacer(anotador);
    if (nuevo === anotador) {
      return false;
    }
    anotador = nuevo;
    aviso = null;
    persistencia.guardarAnotador(anotador);
    audio.reproducir('deshacer', audioSilenciado);
    notificar();
    return true;
  }

  /**
   * Reinicia el anotador a 0–0 con historial vacío.
   * @returns {boolean}
   */
  function reiniciarAnotador() {
    anotador = reiniciarAnotadorDominio();
    aviso = crearAviso('info', 'Anotador reiniciado a 0–0.');
    persistencia.guardarAnotador(anotador);
    audio.reproducir('reiniciar', audioSilenciado);
    notificar();
    return true;
  }

  /**
   * Alterna el estado de silencio de los efectos sonoros del anotador.
   * @returns {boolean}
   */
  function alternarSilencioAudio() {
    audioSilenciado = !audioSilenciado;
    if (audioSilenciado) {
      audio.detenerTodo();
    }
    notificar();
    return audioSilenciado;
  }

  return Object.freeze({
    obtenerEstado,
    suscribir,
    navegarA,
    alternarCartaSeleccion,
    limpiarMano,
    confirmarMano,
    aplicarEntradaMano,
    inspeccionarCarta,
    sumarAnotador,
    restarAnotador,
    deshacerAnotador,
    reiniciarAnotador,
    alternarSilencioAudio,
  });
}
