/**
 * @module domain/storage
 * Serialización, deserialización con validación estricta, prevención de XSS
 * y helpers agnósticos compatibles con la interfaz Web Storage ({ getItem, setItem }).
 */

import { crearMano, validarMano } from './hand.js';
import {
  PUNTAJE_MINIMO,
  PUNTAJE_MAXIMO,
  crearAnotador,
} from './scoreboard.js';

/**
 * @typedef {import('./hand.js').Mano} Mano
 * @typedef {import('./deck.js').Carta} Carta
 * @typedef {import('./deck.js').CartaInput} CartaInput
 * @typedef {import('./scoreboard.js').EstadoAnotador} EstadoAnotador
 * @typedef {import('./scoreboard.js').InstantaneaMarcador} InstantaneaMarcador
 */

/**
 * @typedef {{
 *   getItem: (clave: string) => string | null,
 *   setItem: (clave: string, valor: string) => void
 * }} ProveedorStorage
 */

const PATRON_CARACTERES_CONTROL = /[\u0000-\u001F\u007F]/g;
const PATRON_CARACTERES_HTML = /[<>"'`]/g;

/**
 * Convierte una cadena externa en texto plano seguro eliminando caracteres de control
 * y caracteres de marcado HTML (<, >, ", ', `) para prevenir inyección XSS.
 * @param {unknown} valor
 * @param {number} [maxLongitud=64]
 * @returns {string}
 */
export function sanitizarTextoSeguro(valor, maxLongitud = 64) {
  if (typeof valor !== 'string') {
    return '';
  }

  const limite =
    typeof maxLongitud === 'number' && Number.isInteger(maxLongitud) && maxLongitud >= 0
      ? maxLongitud
      : 64;

  const limpio = valor
    .replace(PATRON_CARACTERES_CONTROL, '')
    .replace(PATRON_CARACTERES_HTML, '')
    .trim();

  return limpio.slice(0, limite);
}

/**
 * Valida que un valor sea un puntaje entero estricto dentro de [0, 30].
 * @param {unknown} valor
 * @returns {valor is number}
 */
function esPuntajeValido(valor) {
  return (
    typeof valor === 'number' &&
    Number.isInteger(valor) &&
    valor >= PUNTAJE_MINIMO &&
    valor <= PUNTAJE_MAXIMO
  );
}

/**
 * Valida la mano con crearMano y serializa únicamente [{ numero, palo }] en JSON limpio.
 * @param {readonly (Carta | CartaInput)[]} mano
 * @returns {string}
 */
export function serializarMano(mano) {
  const manoCanonica = crearMano(mano);
  const payload = manoCanonica.map(({ numero, palo }) => ({ numero, palo }));
  return JSON.stringify(payload);
}

/**
 * Deserializa y valida estrictamente una mano en JSON.
 * Ante datos ausentes, malformados, cartas inválidas o duplicadas, degrada a null sin lanzar.
 * @param {unknown} rawJson
 * @returns {Mano | null}
 */
export function deserializarMano(rawJson) {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    return null;
  }

  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }

  const resultado = validarMano(parsed);
  return resultado.valida ? resultado.mano : null;
}

/**
 * Valida y serializa un EstadoAnotador como JSON limpio { nosotros, ellos, historial }.
 * @param {EstadoAnotador} estado
 * @returns {string}
 */
export function serializarAnotador(estado) {
  if (
    estado === null ||
    typeof estado !== 'object' ||
    Array.isArray(estado) ||
    estado.equipos === null ||
    typeof estado.equipos !== 'object' ||
    !Array.isArray(estado.historial)
  ) {
    throw new TypeError('El estado del anotador a serializar no es válido.');
  }

  const nosotros = estado.equipos.nosotros?.puntos;
  const ellos = estado.equipos.ellos?.puntos;

  if (!esPuntajeValido(nosotros) || !esPuntajeValido(ellos)) {
    throw new RangeError('Los puntajes del anotador a serializar están fuera de rango.');
  }

  const historial = estado.historial.map((snap) => {
    if (
      snap === null ||
      typeof snap !== 'object' ||
      Array.isArray(snap) ||
      !esPuntajeValido(snap.nosotros) ||
      !esPuntajeValido(snap.ellos)
    ) {
      throw new RangeError('El historial del anotador contiene entradas inválidas.');
    }
    return { nosotros: snap.nosotros, ellos: snap.ellos };
  });

  return JSON.stringify({ nosotros, ellos, historial });
}

/**
 * Deserializa y valida estrictamente un EstadoAnotador desde JSON.
 * Ante cualquier corrupción, tipo erróneo o valor fuera de 0..30, degrada a crearAnotador().
 * @param {unknown} rawJson
 * @returns {EstadoAnotador}
 */
export function deserializarAnotador(rawJson) {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    return crearAnotador();
  }

  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return crearAnotador();
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return crearAnotador();
  }

  const { nosotros, ellos, historial } = /** @type {Record<string, unknown>} */ (parsed);

  if (!esPuntajeValido(nosotros) || !esPuntajeValido(ellos)) {
    return crearAnotador();
  }

  if (!Array.isArray(historial)) {
    return crearAnotador();
  }

  /** @type {InstantaneaMarcador[]} */
  const historialValidado = [];
  for (const entrada of historial) {
    if (entrada === null || typeof entrada !== 'object' || Array.isArray(entrada)) {
      return crearAnotador();
    }
    const { nosotros: hNos, ellos: hEllos } = /** @type {Record<string, unknown>} */ (entrada);
    if (!esPuntajeValido(hNos) || !esPuntajeValido(hEllos)) {
      return crearAnotador();
    }
    historialValidado.push(Object.freeze({ nosotros: hNos, ellos: hEllos }));
  }

  return crearAnotador({ nosotros, ellos, historial: historialValidado });
}

/**
 * Carga y valida un valor desde un proveedor compatible con Web Storage ({ getItem }),
 * devolviendo fallback ante ausencia, corrupción o errores de acceso.
 * @template T
 * @param {ProveedorStorage | null | undefined} storage
 * @param {string} clave
 * @param {(raw: string) => T | null | undefined} deserializador
 * @param {T} fallback
 * @returns {T}
 */
export function cargarDesdeStorage(storage, clave, deserializador, fallback) {
  if (
    storage === null ||
    storage === undefined ||
    typeof storage !== 'object' ||
    typeof storage.getItem !== 'function' ||
    typeof clave !== 'string' ||
    typeof deserializador !== 'function'
  ) {
    return fallback;
  }

  try {
    const raw = storage.getItem(clave);
    if (raw === null || raw === undefined) {
      return fallback;
    }
    const valor = deserializador(raw);
    return valor === null || valor === undefined ? fallback : valor;
  } catch {
    return fallback;
  }
}

/**
 * Serializa y guarda un valor en un proveedor compatible con Web Storage ({ setItem }),
 * capturando errores de serialización, permisos o cuota excedida.
 * @template T
 * @param {ProveedorStorage | null | undefined} storage
 * @param {string} clave
 * @param {T} valor
 * @param {(val: T) => string} serializador
 * @returns {boolean}
 */
export function guardarEnStorage(storage, clave, valor, serializador) {
  if (
    storage === null ||
    storage === undefined ||
    typeof storage !== 'object' ||
    typeof storage.setItem !== 'function' ||
    typeof clave !== 'string' ||
    typeof serializador !== 'function'
  ) {
    return false;
  }

  try {
    const serializado = serializador(valor);
    storage.setItem(clave, serializado);
    return true;
  } catch {
    return false;
  }
}
