/**
 * @module domain/hand
 * Contrato agnóstico Carta[], validación de manos de 3 cartas y evaluación integral.
 */

import { normalizarCarta } from './deck.js';
import { obtenerPesoCarta, consultarAQueMata } from './hierarchy.js';
import { calcularEnvido } from './envido.js';

/**
 * @typedef {import('./deck.js').Carta} Carta
 * @typedef {import('./deck.js').CartaInput} CartaInput
 * @typedef {import('./hierarchy.js').ResultadoComparacionCarta} ResultadoComparacionCarta
 * @typedef {import('./envido.js').ResultadoEnvido} ResultadoEnvido
 */

/**
 * @typedef {readonly [Carta, Carta, Carta]} Mano
 */

/**
 * @typedef {Readonly<{
 *   carta: Carta,
 *   peso: number,
 *   nivel: number
 * }>} DetalleJerarquiaCarta
 */

/**
 * @typedef {Readonly<{
 *   mano: Mano,
 *   jerarquia: readonly DetalleJerarquiaCarta[],
 *   envido: ResultadoEnvido,
 *   comparaciones: readonly ResultadoComparacionCarta[]
 * }>} EvaluacionMano
 */

/**
 * Valida que la colección contenga exactamente 3 cartas válidas y distintas entre sí,
 * preservando el orden original en una copia congelada.
 * @param {unknown} cartas
 * @returns {{ valida: true, mano: Mano } | { valida: false, error: string }}
 */
export function validarMano(cartas) {
  if (!Array.isArray(cartas)) {
    return Object.freeze({
      valida: false,
      error: 'La mano debe ser un arreglo de exactamente 3 cartas.',
    });
  }

  if (cartas.length !== 3) {
    return Object.freeze({
      valida: false,
      error: `La mano debe tener exactamente 3 cartas; se recibieron ${cartas.length}.`,
    });
  }

  /** @type {Carta[]} */
  const normalizadas = [];
  const idsVistos = new Set();

  for (let i = 0; i < cartas.length; i += 1) {
    let carta;
    try {
      carta = normalizarCarta(cartas[i]);
    } catch (err) {
      return Object.freeze({
        valida: false,
        error: `Carta inválida en posición ${i}: ${err instanceof Error ? err.message : String(err)}`,
      });
    }

    if (idsVistos.has(carta.id)) {
      return Object.freeze({
        valida: false,
        error: `La mano contiene una carta duplicada: ${carta.id}.`,
      });
    }

    idsVistos.add(carta.id);
    normalizadas.push(carta);
  }

  const mano = /** @type {Mano} */ (Object.freeze(normalizadas));
  return Object.freeze({ valida: true, mano });
}

/**
 * Crea y devuelve una Mano canónica congelada de 3 cartas distintas en el orden recibido.
 * Lanza un error descriptivo si la mano es inválida.
 * @param {readonly (Carta | CartaInput)[]} cartas
 * @returns {Mano}
 */
export function crearMano(cartas) {
  const resultado = validarMano(cartas);
  if (!resultado.valida) {
    throw new RangeError(resultado.error);
  }
  return resultado.mano;
}

/**
 * Punto de entrada agnóstico para evaluar una mano de 3 cartas (jerarquía, envido sin Flor
 * y comparaciones "a qué mata" contra las otras 39 cartas de la baraja) sin mutar la entrada.
 * @param {readonly (Carta | CartaInput)[]} cartas
 * @returns {EvaluacionMano}
 */
export function evaluarMano(cartas) {
  const mano = crearMano(cartas);

  const jerarquia = Object.freeze(
    mano.map((carta) => {
      const peso = obtenerPesoCarta(carta);
      return Object.freeze({
        carta,
        peso,
        nivel: peso,
      });
    })
  );

  const envido = calcularEnvido(mano);
  const comparaciones = Object.freeze(mano.map((carta) => consultarAQueMata(carta)));

  return Object.freeze({
    mano,
    jerarquia,
    envido,
    comparaciones,
  });
}
