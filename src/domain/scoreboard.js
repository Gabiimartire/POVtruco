/**
 * @module domain/scoreboard
 * Anotador puro e inmutable para Truco argentino a 30 puntos
 * (malas 0–15, buenas 16–30) con suma/resta acotadas, reinicio y deshacer (undo).
 */

/**
 * @typedef {'nosotros' | 'ellos'} EquipoId
 */

/**
 * @typedef {'malas' | 'buenas'} ZonaPuntaje
 */

/**
 * @typedef {Readonly<{
 *   puntos: number,
 *   zona: ZonaPuntaje,
 *   gano: boolean
 * }>} EstadoEquipo
 */

/**
 * @typedef {Readonly<{
 *   nosotros: number,
 *   ellos: number
 * }>} InstantaneaMarcador
 */

/**
 * @typedef {Readonly<{
 *   equipos: Readonly<{ nosotros: EstadoEquipo, ellos: EstadoEquipo }>,
 *   ganador: EquipoId | null,
 *   historial: readonly InstantaneaMarcador[],
 *   puedeDeshacer: boolean
 * }>} EstadoAnotador
 */

export const PUNTAJE_MINIMO = 0;
export const PUNTAJE_LIMITE_MALAS = 15;
export const PUNTAJE_INICIO_BUENAS = 16;
export const PUNTAJE_MAXIMO = 30;

/** @type {readonly EquipoId[]} */
export const EQUIPOS = Object.freeze(['nosotros', 'ellos']);

const EQUIPOS_SET = new Set(EQUIPOS);

/**
 * Valida que un puntaje sea un entero estricto dentro de [0, 30].
 * @param {unknown} puntos
 * @param {string} [nombreCampo='puntos']
 * @returns {number}
 */
function validarPuntaje(puntos, nombreCampo = 'puntos') {
  if (typeof puntos !== 'number' || !Number.isInteger(puntos)) {
    throw new TypeError(
      `El campo "${nombreCampo}" debe ser un entero estricto; se recibió ${typeof puntos} (${String(puntos)}).`
    );
  }
  if (puntos < PUNTAJE_MINIMO || puntos > PUNTAJE_MAXIMO) {
    throw new RangeError(
      `El campo "${nombreCampo}" debe estar entre ${PUNTAJE_MINIMO} y ${PUNTAJE_MAXIMO}; se recibió ${puntos}.`
    );
  }
  return puntos;
}

/**
 * Valida que el identificador de equipo sea 'nosotros' o 'ellos'.
 * @param {unknown} equipo
 * @returns {EquipoId}
 */
function validarEquipo(equipo) {
  if (typeof equipo !== 'string' || !EQUIPOS_SET.has(/** @type {EquipoId} */ (equipo))) {
    throw new RangeError(
      `Equipo inválido: "${String(equipo)}". Equipos válidos: ${EQUIPOS.join(', ')}.`
    );
  }
  return /** @type {EquipoId} */ (equipo);
}

/**
 * Valida que la cantidad a sumar o restar sea un entero positivo (>= 1).
 * @param {unknown} cantidad
 * @returns {number}
 */
function validarCantidad(cantidad) {
  if (typeof cantidad !== 'number' || !Number.isInteger(cantidad)) {
    throw new TypeError(
      `La cantidad debe ser un entero estricto; se recibió ${typeof cantidad} (${String(cantidad)}).`
    );
  }
  if (cantidad < 1) {
    throw new RangeError(`La cantidad debe ser un entero positivo (>= 1); se recibió ${cantidad}.`);
  }
  return cantidad;
}

/**
 * Valida la estructura mínima de un EstadoAnotador recibido en operaciones puras.
 * @param {unknown} estado
 * @returns {EstadoAnotador}
 */
function validarEstadoAnotador(estado) {
  if (estado === null || typeof estado !== 'object' || Array.isArray(estado)) {
    throw new TypeError('El estado del anotador debe ser un objeto válido.');
  }
  const candidato = /** @type {Record<string, unknown>} */ (estado);
  if (
    candidato.equipos === null ||
    typeof candidato.equipos !== 'object' ||
    Array.isArray(candidato.equipos) ||
    !Array.isArray(candidato.historial)
  ) {
    throw new TypeError('El estado del anotador no cumple la estructura esperada.');
  }
  const equipos = /** @type {Record<string, unknown>} */ (candidato.equipos);
  for (const id of EQUIPOS) {
    const eq = equipos[id];
    if (eq === null || typeof eq !== 'object' || Array.isArray(eq)) {
      throw new TypeError(`Falta el estado válido del equipo "${id}".`);
    }
    validarPuntaje(/** @type {Record<string, unknown>} */ (eq).puntos, `equipos.${id}.puntos`);
  }
  return /** @type {EstadoAnotador} */ (estado);
}

/**
 * Clasifica un puntaje entero (0..30) en 'malas' (0..15) o 'buenas' (16..30).
 * @param {number} puntos
 * @returns {ZonaPuntaje}
 */
export function clasificarZona(puntos) {
  const validado = validarPuntaje(puntos);
  return validado <= PUNTAJE_LIMITE_MALAS ? 'malas' : 'buenas';
}

/**
 * Construye un EstadoEquipo congelado a partir de un puntaje ya validado.
 * @param {number} puntos
 * @returns {EstadoEquipo}
 */
function construirEstadoEquipo(puntos) {
  return Object.freeze({
    puntos,
    zona: clasificarZona(puntos),
    gano: puntos === PUNTAJE_MAXIMO,
  });
}

/**
 * Construye un EstadoAnotador inmutable y congelado.
 * @param {number} nosotros
 * @param {number} ellos
 * @param {readonly InstantaneaMarcador[]} historial
 * @returns {EstadoAnotador}
 */
function construirEstadoAnotador(nosotros, ellos, historial) {
  const estadoNosotros = construirEstadoEquipo(nosotros);
  const estadoEllos = construirEstadoEquipo(ellos);

  /** @type {EquipoId | null} */
  let ganador = null;
  if (estadoNosotros.gano) {
    ganador = 'nosotros';
  } else if (estadoEllos.gano) {
    ganador = 'ellos';
  }

  const historialCongelado = Object.freeze(
    historial.map((snap) =>
      Object.freeze({
        nosotros: validarPuntaje(snap.nosotros, 'historial.nosotros'),
        ellos: validarPuntaje(snap.ellos, 'historial.ellos'),
      })
    )
  );

  return Object.freeze({
    equipos: Object.freeze({
      nosotros: estadoNosotros,
      ellos: estadoEllos,
    }),
    ganador,
    historial: historialCongelado,
    puedeDeshacer: historialCongelado.length > 0,
  });
}

/**
 * Crea un estado inicial inmutable del anotador (0–30, modalidad estándar).
 * @param {{ nosotros?: number, ellos?: number, historial?: readonly InstantaneaMarcador[] }} [inicial]
 * @returns {EstadoAnotador}
 */
export function crearAnotador(inicial = { nosotros: 0, ellos: 0 }) {
  if (inicial === null || typeof inicial !== 'object' || Array.isArray(inicial)) {
    throw new TypeError('El estado inicial del anotador debe ser un objeto { nosotros, ellos }.');
  }

  const nosotros = validarPuntaje(inicial.nosotros ?? 0, 'nosotros');
  const ellos = validarPuntaje(inicial.ellos ?? 0, 'ellos');

  /** @type {readonly InstantaneaMarcador[]} */
  let historial = [];
  if (inicial.historial !== undefined) {
    if (!Array.isArray(inicial.historial)) {
      throw new TypeError('El historial inicial del anotador debe ser un arreglo.');
    }
    for (const entrada of inicial.historial) {
      if (entrada === null || typeof entrada !== 'object' || Array.isArray(entrada)) {
        throw new TypeError('Cada entrada del historial debe ser un objeto { nosotros, ellos }.');
      }
    }
    historial = inicial.historial;
  }

  return construirEstadoAnotador(nosotros, ellos, historial);
}

/**
 * Suma puntos a un equipo acotando al máximo de 30.
 * Si el puntaje no cambia (no-op en 30), devuelve el mismo estado sin ensuciar el historial.
 * @param {EstadoAnotador} estado
 * @param {EquipoId} equipo
 * @param {number} [cantidad=1]
 * @returns {EstadoAnotador}
 */
export function sumarPuntos(estado, equipo, cantidad = 1) {
  const actual = validarEstadoAnotador(estado);
  const equipoValido = validarEquipo(equipo);
  const delta = validarCantidad(cantidad);

  const puntosActuales = actual.equipos[equipoValido].puntos;
  const puntosNuevos = Math.min(PUNTAJE_MAXIMO, puntosActuales + delta);

  if (puntosNuevos === puntosActuales) {
    return actual;
  }

  const instantaneaPrevia = Object.freeze({
    nosotros: actual.equipos.nosotros.puntos,
    ellos: actual.equipos.ellos.puntos,
  });

  const nosotros = equipoValido === 'nosotros' ? puntosNuevos : actual.equipos.nosotros.puntos;
  const ellos = equipoValido === 'ellos' ? puntosNuevos : actual.equipos.ellos.puntos;

  return construirEstadoAnotador(nosotros, ellos, [...actual.historial, instantaneaPrevia]);
}

/**
 * Resta puntos a un equipo acotando al mínimo de 0.
 * Si el puntaje no cambia (no-op en 0), devuelve el mismo estado sin ensuciar el historial.
 * @param {EstadoAnotador} estado
 * @param {EquipoId} equipo
 * @param {number} [cantidad=1]
 * @returns {EstadoAnotador}
 */
export function restarPuntos(estado, equipo, cantidad = 1) {
  const actual = validarEstadoAnotador(estado);
  const equipoValido = validarEquipo(equipo);
  const delta = validarCantidad(cantidad);

  const puntosActuales = actual.equipos[equipoValido].puntos;
  const puntosNuevos = Math.max(PUNTAJE_MINIMO, puntosActuales - delta);

  if (puntosNuevos === puntosActuales) {
    return actual;
  }

  const instantaneaPrevia = Object.freeze({
    nosotros: actual.equipos.nosotros.puntos,
    ellos: actual.equipos.ellos.puntos,
  });

  const nosotros = equipoValido === 'nosotros' ? puntosNuevos : actual.equipos.nosotros.puntos;
  const ellos = equipoValido === 'ellos' ? puntosNuevos : actual.equipos.ellos.puntos;

  return construirEstadoAnotador(nosotros, ellos, [...actual.historial, instantaneaPrevia]);
}

/**
 * Revierte el último cambio efectivo del marcador.
 * Si el historial está vacío, retorna el mismo estado sin cambios ni errores.
 * @param {EstadoAnotador} estado
 * @returns {EstadoAnotador}
 */
export function deshacer(estado) {
  const actual = validarEstadoAnotador(estado);

  if (actual.historial.length === 0) {
    return actual;
  }

  const ultimaInstantanea = actual.historial[actual.historial.length - 1];
  const historialRestante = actual.historial.slice(0, -1);

  return construirEstadoAnotador(
    ultimaInstantanea.nosotros,
    ultimaInstantanea.ellos,
    historialRestante
  );
}

/**
 * Retorna un nuevo estado inicial limpio (0–0) con historial vacío.
 * @returns {EstadoAnotador}
 */
export function reiniciarAnotador() {
  return crearAnotador({ nosotros: 0, ellos: 0 });
}
