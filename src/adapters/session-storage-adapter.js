/**
 * @module adapters/session-storage-adapter
 * Adaptador defensivo de persistencia en sessionStorage sobre src/domain/storage.js.
 * Nunca lanza excepciones ante storage bloqueado, ausente, lleno o datos corruptos.
 */

import {
  cargarDesdeStorage,
  guardarEnStorage,
  serializarMano,
  deserializarMano,
  serializarAnotador,
  deserializarAnotador,
  crearAnotador,
} from '../domain/index.js';

export const CLAVE_MANO = 'povtruco:v1:mano';
export const CLAVE_ANOTADOR = 'povtruco:v1:anotador';

/**
 * Resuelve el proveedor de storage de forma segura (absorbiendo SecurityError).
 * @param {Storage | { getItem: Function, setItem: Function, removeItem?: Function } | null | undefined} storage
 * @returns {{ getItem: Function, setItem: Function, removeItem?: Function } | null}
 */
function resolverStorage(storage) {
  if (storage !== undefined) {
    return storage ?? null;
  }
  try {
    return typeof globalThis !== 'undefined' && globalThis.sessionStorage
      ? globalThis.sessionStorage
      : null;
  } catch {
    return null;
  }
}

/**
 * Crea un adaptador defensivo de persistencia de sesión para mano y anotador.
 * @param {Storage | { getItem: Function, setItem: Function, removeItem?: Function } | null} [storage]
 */
export function crearAdaptadorPersistencia(storage) {
  const proveedor = resolverStorage(storage);

  return Object.freeze({
    /**
     * Carga y valida la mano persistida; degrada a null ante ausencia o corrupción.
     * @returns {import('../domain/hand.js').Mano | null}
     */
    cargarMano() {
      return cargarDesdeStorage(proveedor, CLAVE_MANO, deserializarMano, null);
    },

    /**
     * Valida y guarda la mano en sessionStorage; devuelve false si falla o está bloqueado.
     * @param {readonly (import('../domain/deck.js').Carta | import('../domain/deck.js').CartaInput)[]} mano
     * @returns {boolean}
     */
    guardarMano(mano) {
      return guardarEnStorage(proveedor, CLAVE_MANO, mano, serializarMano);
    },

    /**
     * Elimina la clave de mano del almacenamiento si es posible, sin lanzar errores.
     * @returns {boolean}
     */
    limpiarMano() {
      if (!proveedor || typeof proveedor.removeItem !== 'function') {
        return false;
      }
      try {
        proveedor.removeItem(CLAVE_MANO);
        return true;
      } catch {
        return false;
      }
    },

    /**
     * Carga y valida el estado del anotador; degrada a crearAnotador() (0–0, malas).
     * @returns {import('../domain/scoreboard.js').EstadoAnotador}
     */
    cargarAnotador() {
      return cargarDesdeStorage(
        proveedor,
        CLAVE_ANOTADOR,
        deserializarAnotador,
        crearAnotador()
      );
    },

    /**
     * Valida y guarda el estado del anotador; devuelve false si falla o está bloqueado.
     * @param {import('../domain/scoreboard.js').EstadoAnotador} estado
     * @returns {boolean}
     */
    guardarAnotador(estado) {
      return guardarEnStorage(proveedor, CLAVE_ANOTADOR, estado, serializarAnotador);
    },
  });
}
