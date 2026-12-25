/**
 * @module adapters/manual-hand-adapter
 * Implementación Fase 2 del contrato HandInputAdapter (selector manual de 3 cartas distintas).
 * Consume exclusivamente src/domain/index.js (SSOT) y soporta precarga parcial (0..2) para fallback.
 */

import {
  PALOS,
  NUMEROS_VALIDOS,
  MAZO_40,
  crearMazo,
  esPaloValido,
  esNumeroValido,
  obtenerCarta,
  normalizarCarta,
  validarMano,
} from '../domain/index.js';

/**
 * Devuelve el catálogo oficial de 40 cartas agrupado por palo (SSOT).
 * @returns {readonly Readonly<{ palo: import('../domain/deck.js').Palo, cartas: readonly import('../domain/deck.js').Carta[] }>[]}
 */
export function obtenerCatalogoCartasPorPalo() {
  const mazo = crearMazo();
  return Object.freeze(
    PALOS.map((palo) =>
      Object.freeze({
        palo,
        cartas: Object.freeze(
          NUMEROS_VALIDOS.map((numero) => {
            const encontrada = mazo.find((c) => c.palo === palo && c.numero === numero);
            return encontrada ?? obtenerCarta(numero, palo);
          })
        ),
      })
    )
  );
}

/**
 * Crea el adaptador manual de entrada de mano cumpliendo la interfaz HandInputAdapter.
 */
export function crearAdaptadorManoManual() {
  /** @type {import('../domain/deck.js').Carta[]} */
  let seleccion = [];
  /** @type {((res: Readonly<{ origen: 'manual', cartas: readonly import('../domain/deck.js').Carta[], completa: boolean }>) => void) | null} */
  let onResultadoCallback = null;

  const catalogo = obtenerCatalogoCartasPorPalo();

  function obtenerSeleccion() {
    return Object.freeze([...seleccion]);
  }

  /**
   * Alterna una carta en la selección manual (0..3 sin duplicados).
   * @param {number} numero
   * @param {import('../domain/deck.js').Palo} palo
   */
  function alternarCarta(numero, palo) {
    if (!esNumeroValido(numero) || !esPaloValido(palo)) {
      return Object.freeze({
        ok: false,
        motivo: 'carta-invalida',
        seleccion: obtenerSeleccion(),
      });
    }

    const carta = obtenerCarta(numero, palo);
    const indice = seleccion.findIndex((c) => c.id === carta.id);

    if (indice !== -1) {
      seleccion = seleccion.filter((c) => c.id !== carta.id);
      return Object.freeze({
        ok: true,
        accion: 'removida',
        carta,
        seleccion: obtenerSeleccion(),
      });
    }

    if (seleccion.length >= 3) {
      return Object.freeze({
        ok: false,
        motivo: 'mano-completa',
        seleccion: obtenerSeleccion(),
      });
    }

    seleccion = [...seleccion, carta];
    return Object.freeze({
      ok: true,
      accion: 'agregada',
      carta,
      seleccion: obtenerSeleccion(),
    });
  }

  /**
   * Precarga de forma defensiva 0..2 (o hasta 3) cartas válidas únicas (soporte de fallback manual).
   * Ignora cartas inválidas o duplicadas sin lanzar excepciones.
   * @param {readonly unknown[]} cartas
   */
  function precargarParcial(cartas) {
    if (!Array.isArray(cartas)) {
      seleccion = [];
      return obtenerSeleccion();
    }

    /** @type {import('../domain/deck.js').Carta[]} */
    const validas = [];
    const vistos = new Set();

    for (const entrada of cartas) {
      if (validas.length >= 3) {
        break;
      }
      try {
        const canonica = normalizarCarta(entrada);
        if (!vistos.has(canonica.id)) {
          vistos.add(canonica.id);
          validas.push(canonica);
        }
      } catch {
        // Ignorar entradas inválidas durante precarga parcial de fallback.
      }
    }

    seleccion = validas;
    return obtenerSeleccion();
  }

  function limpiar() {
    seleccion = [];
    return obtenerSeleccion();
  }

  /**
   * Valida la selección actual y emite ResultadoEntradaMano si está iniciada.
   */
  function confirmar() {
    const validacion = validarMano(seleccion);
    if (!validacion.valida) {
      return Object.freeze({
        ok: false,
        error: validacion.error,
      });
    }

    const resultado = Object.freeze({
      origen: /** @type {const} */ ('manual'),
      cartas: Object.freeze([...validacion.mano]),
      completa: true,
    });

    if (typeof onResultadoCallback === 'function') {
      onResultadoCallback(resultado);
    }

    return Object.freeze({
      ok: true,
      resultado,
    });
  }

  return Object.freeze({
    tipo: /** @type {const} */ ('manual'),
    disponible: () => MAZO_40.length === 40,
    /**
     * @param {(res: Readonly<{ origen: 'manual', cartas: readonly import('../domain/deck.js').Carta[], completa: boolean }>) => void} onResultado
     */
    iniciar(onResultado) {
      onResultadoCallback = typeof onResultado === 'function' ? onResultado : null;
    },
    detener() {
      onResultadoCallback = null;
    },
    obtenerCatalogo: () => catalogo,
    obtenerSeleccion,
    alternarCarta,
    precargarParcial,
    limpiar,
    confirmar,
  });
}
