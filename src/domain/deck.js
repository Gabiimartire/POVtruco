/**
 * @module domain/deck
 * Fuente Única de Verdad (SSOT) de la baraja española de 40 cartas
 * para las reglas oficiales del Truco argentino.
 */

/**
 * @typedef {'oro' | 'copa' | 'espada' | 'basto'} Palo
 */

/**
 * @typedef {1 | 2 | 3 | 4 | 5 | 6 | 7 | 10 | 11 | 12} NumeroCarta
 */

/**
 * @typedef {Readonly<{
 *   id: string,
 *   numero: NumeroCarta,
 *   palo: Palo,
 *   peso: number,
 *   envido: number
 * }>} Carta
 */

/**
 * @typedef {{ numero: number, palo: Palo }} CartaInput
 */

/** @type {readonly Palo[]} */
export const PALOS = Object.freeze(['oro', 'copa', 'espada', 'basto']);

/** @type {readonly NumeroCarta[]} */
export const NUMEROS_VALIDOS = Object.freeze([1, 2, 3, 4, 5, 6, 7, 10, 11, 12]);

const PALOS_SET = new Set(PALOS);
const NUMEROS_SET = new Set(NUMEROS_VALIDOS);

/**
 * Calcula el peso oficial de jerarquía (0..13) según las reglas del Truco argentino.
 * @param {NumeroCarta} numero
 * @param {Palo} palo
 * @returns {number}
 */
function calcularPesoOficial(numero, palo) {
  if (numero === 1 && palo === 'espada') return 13;
  if (numero === 1 && palo === 'basto') return 12;
  if (numero === 7 && palo === 'espada') return 11;
  if (numero === 7 && palo === 'oro') return 10;
  if (numero === 3) return 9;
  if (numero === 2) return 8;
  if (numero === 1) return 7; // 1 de oro y 1 de copa (anchos falsos)
  if (numero === 12) return 6;
  if (numero === 11) return 5;
  if (numero === 10) return 4;
  if (numero === 7) return 3; // 7 de copa y 7 de basto (sietes falsos)
  if (numero === 6) return 2;
  if (numero === 5) return 1;
  return 0; // 4 de cualquier palo
}

/**
 * Calcula el valor nominal de envido (0..7) para una carta oficial.
 * @param {NumeroCarta} numero
 * @returns {number}
 */
function calcularEnvidoOficial(numero) {
  return numero >= 10 ? 0 : numero;
}

/** @type {Map<string, Carta>} */
const INDICE_CARTAS = new Map();

/** @type {Carta[]} */
const cartasConstruidas = [];

for (const palo of PALOS) {
  for (const numero of NUMEROS_VALIDOS) {
    const id = `${numero}-${palo}`;
    /** @type {Carta} */
    const carta = Object.freeze({
      id,
      numero,
      palo,
      peso: calcularPesoOficial(numero, palo),
      envido: calcularEnvidoOficial(numero),
    });
    cartasConstruidas.push(carta);
    INDICE_CARTAS.set(id, carta);
  }
}

/** @type {readonly Carta[]} */
export const MAZO_40 = Object.freeze(cartasConstruidas);

/**
 * Devuelve una copia superficial congelada de las 40 cartas canónicas.
 * @returns {readonly Carta[]}
 */
export function crearMazo() {
  return Object.freeze([...MAZO_40]);
}

/**
 * Verifica si el valor es uno de los 4 palos oficiales de la baraja española.
 * @param {unknown} palo
 * @returns {palo is Palo}
 */
export function esPaloValido(palo) {
  return typeof palo === 'string' && PALOS_SET.has(/** @type {Palo} */ (palo));
}

/**
 * Verifica si el valor es un entero estricto perteneciente a la baraja española de 40 cartas.
 * @param {unknown} numero
 * @returns {numero is NumeroCarta}
 */
export function esNumeroValido(numero) {
  return (
    typeof numero === 'number' &&
    Number.isInteger(numero) &&
    NUMEROS_SET.has(/** @type {NumeroCarta} */ (numero))
  );
}

/**
 * Obtiene la instancia canónica congelada de una carta de la baraja de 40 cartas.
 * @param {number} numero
 * @param {Palo} palo
 * @returns {Carta}
 */
export function obtenerCarta(numero, palo) {
  if (typeof numero !== 'number' || !Number.isInteger(numero)) {
    throw new TypeError(`El número de carta debe ser un entero estricto; se recibió ${typeof numero} (${String(numero)}).`);
  }
  if (!NUMEROS_SET.has(/** @type {NumeroCarta} */ (numero))) {
    throw new RangeError(`Número de carta fuera de la baraja española de 40 cartas: ${numero}.`);
  }
  if (typeof palo !== 'string') {
    throw new TypeError(`El palo de carta debe ser un string; se recibió ${typeof palo}.`);
  }
  if (!PALOS_SET.has(/** @type {Palo} */ (palo))) {
    throw new RangeError(`Palo de carta inválido: "${palo}". Palos válidos: ${PALOS.join(', ')}.`);
  }

  const carta = INDICE_CARTAS.get(`${numero}-${palo}`);
  if (!carta) {
    throw new RangeError(`Carta inexistente en la baraja oficial: ${numero}-${palo}.`);
  }
  return carta;
}

/**
 * Valida una entrada de carta con tipos estrictos y devuelve la Carta canónica de MAZO_40,
 * ignorando cualquier campo externo (como peso, envido o id).
 * @param {unknown} entrada
 * @returns {Carta}
 */
export function normalizarCarta(entrada) {
  if (entrada === null || typeof entrada !== 'object' || Array.isArray(entrada)) {
    throw new TypeError('La carta debe ser un objeto con las propiedades { numero, palo }.');
  }

  const { numero, palo } = /** @type {{ numero: unknown, palo: unknown }} */ (entrada);
  return obtenerCarta(/** @type {number} */ (numero), /** @type {Palo} */ (palo));
}
