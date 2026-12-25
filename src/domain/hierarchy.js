/**
 * @module domain/hierarchy
 * Jerarquía oficial de 14 niveles (0–13) y consulta "a qué mata" del Truco argentino.
 */

import { MAZO_40, normalizarCarta } from './deck.js';

/**
 * @typedef {import('./deck.js').Carta} Carta
 * @typedef {import('./deck.js').CartaInput} CartaInput
 */

/**
 * @typedef {'mata' | 'empata' | 'pierde'} ResultadoComparacion
 */

/**
 * @typedef {Readonly<{
 *   carta: Carta,
 *   mata: readonly Carta[],
 *   empata: readonly Carta[],
 *   pierde: readonly Carta[]
 * }>} ResultadoComparacionCarta
 */

/**
 * Devuelve el peso oficial de jerarquía (entero estricto 0..13) de una carta.
 * @param {Carta | CartaInput} carta
 * @returns {number}
 */
export function obtenerPesoCarta(carta) {
  const canonica = normalizarCarta(carta);
  return canonica.peso;
}

/**
 * Compara dos cartas según la jerarquía oficial del Truco argentino.
 * @param {Carta | CartaInput} cartaA
 * @param {Carta | CartaInput} cartaB
 * @returns {ResultadoComparacion}
 */
export function compararCartas(cartaA, cartaB) {
  const pesoA = obtenerPesoCarta(cartaA);
  const pesoB = obtenerPesoCarta(cartaB);

  if (pesoA > pesoB) return 'mata';
  if (pesoA < pesoB) return 'pierde';
  return 'empata';
}

/**
 * Evalúa una carta contra las otras 39 cartas de la baraja española (sin excluir
 * otras cartas propias de la mano), clasificando en mata, empata y pierde.
 * @param {Carta | CartaInput} carta
 * @param {readonly Carta[]} [mazo=MAZO_40]
 * @returns {ResultadoComparacionCarta}
 */
export function consultarAQueMata(carta, mazo = MAZO_40) {
  if (!Array.isArray(mazo)) {
    throw new TypeError('El mazo debe ser un arreglo de cartas.');
  }

  const canonica = normalizarCarta(carta);
  /** @type {Carta[]} */
  const mata = [];
  /** @type {Carta[]} */
  const empata = [];
  /** @type {Carta[]} */
  const pierde = [];

  for (const candidata of mazo) {
    const oponente = normalizarCarta(candidata);
    if (oponente.id === canonica.id) {
      continue;
    }

    if (canonica.peso > oponente.peso) {
      mata.push(oponente);
    } else if (canonica.peso === oponente.peso) {
      empata.push(oponente);
    } else {
      pierde.push(oponente);
    }
  }

  mata.sort((a, b) => b.peso - a.peso);
  pierde.sort((a, b) => a.peso - b.peso);

  return Object.freeze({
    carta: canonica,
    mata: Object.freeze(mata),
    empata: Object.freeze(empata),
    pierde: Object.freeze(pierde),
  });
}
