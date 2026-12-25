/**
 * @module domain/envido
 * Cálculo puro e inmutable de envido según las reglas oficiales del Truco argentino (sin Flor).
 */

import { normalizarCarta } from './deck.js';

/**
 * @typedef {import('./deck.js').Carta} Carta
 * @typedef {import('./deck.js').CartaInput} CartaInput
 */

/**
 * @typedef {Readonly<{
 *   puntos: number,
 *   cartasUsadas: readonly Carta[],
 *   tieneEnvidoDePalo: boolean
 * }>} ResultadoEnvido
 */

/**
 * Devuelve el valor nominal de envido de una carta (1..7 nominal; figuras 10, 11, 12 → 0).
 * @param {Carta | CartaInput} carta
 * @returns {number}
 */
export function obtenerValorEnvidoCarta(carta) {
  const canonica = normalizarCarta(carta);
  return canonica.envido;
}

/**
 * Valida y normaliza una mano de exactamente 3 cartas distintas sobre una copia defensiva.
 * @param {unknown} mano
 * @returns {Carta[]}
 */
function normalizarManoParaEnvido(mano) {
  if (!Array.isArray(mano) || mano.length !== 3) {
    throw new RangeError('La mano para calcular envido debe contener exactamente 3 cartas.');
  }

  const copia = [...mano].map((c) => normalizarCarta(c));
  const ids = new Set(copia.map((c) => c.id));
  if (ids.size !== 3) {
    throw new RangeError('La mano no puede contener cartas duplicadas.');
  }

  return copia;
}

/**
 * Calcula el puntaje exacto de envido de una mano válida de 3 cartas sin mutar la entrada
 * y sin implementar detección ni cálculo de Flor.
 * @param {readonly (Carta | CartaInput)[]} mano
 * @returns {ResultadoEnvido}
 */
export function calcularEnvido(mano) {
  const cartas = normalizarManoParaEnvido(mano);

  /** @type {Map<string, Carta[]>} */
  const porPalo = new Map();
  for (const carta of cartas) {
    const grupo = porPalo.get(carta.palo);
    if (grupo) {
      grupo.push(carta);
    } else {
      porPalo.set(carta.palo, [carta]);
    }
  }

  /** @type {Carta[] | null} */
  let grupoMismoPalo = null;
  for (const grupo of porPalo.values()) {
    if (grupo.length >= 2) {
      grupoMismoPalo = grupo;
      break;
    }
  }

  if (grupoMismoPalo !== null) {
    const ordenadas = [...grupoMismoPalo].sort((a, b) => b.envido - a.envido);
    const [primera, segunda] = ordenadas;
    const puntos = primera.envido + segunda.envido + 20;

    return Object.freeze({
      puntos,
      cartasUsadas: Object.freeze([primera, segunda]),
      tieneEnvidoDePalo: true,
    });
  }

  const ordenadasPorEnvido = [...cartas].sort((a, b) => b.envido - a.envido);
  const mejor = ordenadasPorEnvido[0];

  return Object.freeze({
    puntos: mejor.envido,
    cartasUsadas: Object.freeze([mejor]),
    tieneEnvidoDePalo: false,
  });
}
