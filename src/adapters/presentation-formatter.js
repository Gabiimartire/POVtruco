/**
 * @module adapters/presentation-formatter
 * Funciones puras de formateo (sin DOM) que construyen View Models accesibles
 * e independientes del color para evaluación de mano y anotador 0–30.
 */

import {
  obtenerPesoCarta,
  obtenerValorEnvidoCarta,
  PUNTAJE_MINIMO,
  PUNTAJE_LIMITE_MALAS,
  PUNTAJE_INICIO_BUENAS,
  PUNTAJE_MAXIMO,
  EQUIPOS,
  clasificarZona,
  sanitizarTextoSeguro,
} from '../domain/index.js';

/** @type {Readonly<Record<string, string>>} */
const NOMBRES_PALO = Object.freeze({
  oro: 'Oro',
  copa: 'Copa',
  espada: 'Espada',
  basto: 'Basto',
});

/** @type {Readonly<Record<number, Readonly<{ descripcion: string, categoriaFuerza: 'alta' | 'media' | 'baja' }>>>} */
const DESCRIPTORES_JERARQUIA = Object.freeze({
  13: Object.freeze({ descripcion: 'Ancho de Espada', categoriaFuerza: 'alta' }),
  12: Object.freeze({ descripcion: 'Ancho de Basto', categoriaFuerza: 'alta' }),
  11: Object.freeze({ descripcion: 'Siete de Espada', categoriaFuerza: 'alta' }),
  10: Object.freeze({ descripcion: 'Siete de Oro', categoriaFuerza: 'alta' }),
  9: Object.freeze({ descripcion: 'Tres', categoriaFuerza: 'alta' }),
  8: Object.freeze({ descripcion: 'Dos', categoriaFuerza: 'media' }),
  7: Object.freeze({ descripcion: 'Ancho falso', categoriaFuerza: 'media' }),
  6: Object.freeze({ descripcion: 'Doce (Rey)', categoriaFuerza: 'media' }),
  5: Object.freeze({ descripcion: 'Once (Caballo)', categoriaFuerza: 'media' }),
  4: Object.freeze({ descripcion: 'Diez (Sota)', categoriaFuerza: 'media' }),
  3: Object.freeze({ descripcion: 'Siete falso', categoriaFuerza: 'baja' }),
  2: Object.freeze({ descripcion: 'Seis', categoriaFuerza: 'baja' }),
  1: Object.freeze({ descripcion: 'Cinco', categoriaFuerza: 'baja' }),
  0: Object.freeze({ descripcion: 'Cuatro', categoriaFuerza: 'baja' }),
});

/** @type {Readonly<Record<string, string>>} */
const NOMBRES_EQUIPO = Object.freeze({
  nosotros: 'Nosotros',
  ellos: 'Ellos',
});

/**
 * Formatea el nombre legible de un palo oficial de forma segura.
 * @param {string} palo
 * @returns {string}
 */
export function formatearPalo(palo) {
  if (typeof palo === 'string' && NOMBRES_PALO[palo]) {
    return NOMBRES_PALO[palo];
  }
  return sanitizarTextoSeguro(palo, 24);
}

/**
 * Formatea el nombre legible y seguro de una carta (ej. "1 de Espada").
 * @param {{ numero: number, palo: string }} carta
 * @returns {string}
 */
export function formatearNombreCarta(carta) {
  if (!carta || typeof carta !== 'object') {
    return '';
  }
  const numero = Number.isInteger(carta.numero) ? String(carta.numero) : sanitizarTextoSeguro(String(carta.numero ?? ''), 8);
  const palo = formatearPalo(carta.palo);
  return sanitizarTextoSeguro(`${numero} de ${palo}`, 32);
}

/**
 * Devuelve la etiqueta textual y categoría de fuerza para un peso oficial 0..13.
 * @param {number} peso
 */
export function formatearNivelJerarquia(peso) {
  const descriptor = DESCRIPTORES_JERARQUIA[peso];
  if (!descriptor) {
    throw new RangeError(`Peso de jerarquía fuera de rango (0..13): ${String(peso)}`);
  }

  return Object.freeze({
    peso,
    descripcion: descriptor.descripcion,
    etiquetaNivel: `Nivel ${peso}/13 — ${descriptor.descripcion}`,
    categoriaFuerza: descriptor.categoriaFuerza,
  });
}

/**
 * Sanitiza un texto de aviso o entrada externa para mostrar en UI.
 * @param {unknown} texto
 * @returns {string}
 */
export function sanitizarAvisoUI(texto) {
  return sanitizarTextoSeguro(texto, 160);
}

/**
 * Construye un grupo de comparación (mata / empata / pierde) seguro e inmutable.
 * @param {readonly import('../domain/deck.js').Carta[]} cartas
 * @param {string} etiquetaVacia
 */
function construirGrupoComparacion(cartas, etiquetaVacia) {
  const lista = Object.freeze(
    cartas.map((carta) =>
      Object.freeze({
        id: carta.id,
        etiqueta: formatearNombreCarta(carta),
        numero: carta.numero,
        palo: carta.palo,
        peso: obtenerPesoCarta(carta),
      })
    )
  );

  return Object.freeze({
    cantidad: lista.length,
    etiquetaVacia,
    cartas: lista,
  });
}

/**
 * Construye el ModeloVistaEvaluacion a partir de EvaluacionMano y cartaInspeccionadaId.
 * No calcula ni menciona Flor.
 * @param {import('../domain/hand.js').EvaluacionMano | null} evaluacion
 * @param {string | null} [cartaInspeccionadaId]
 */
export function construirVistaEvaluacion(evaluacion, cartaInspeccionadaId = null) {
  if (!evaluacion) {
    return null;
  }

  const idActivo =
    evaluacion.mano.some((c) => c.id === cartaInspeccionadaId)
      ? cartaInspeccionadaId
      : evaluacion.mano[0].id;

  const cartas = Object.freeze(
    evaluacion.jerarquia.map((detalle) => {
      const peso = obtenerPesoCarta(detalle.carta);
      const nivel = formatearNivelJerarquia(peso);
      return Object.freeze({
        id: detalle.carta.id,
        etiqueta: formatearNombreCarta(detalle.carta),
        numero: detalle.carta.numero,
        palo: detalle.carta.palo,
        peso,
        etiquetaNivel: nivel.etiquetaNivel,
        categoriaFuerza: nivel.categoriaFuerza,
        esInspeccionada: detalle.carta.id === idActivo,
      });
    })
  );

  const { puntos, cartasUsadas, tieneEnvidoDePalo } = evaluacion.envido;
  let cartasUsadasTexto;
  let descripcionEnvido;

  if (tieneEnvidoDePalo) {
    const nombres = cartasUsadas.map((c) => formatearNombreCarta(c));
    cartasUsadasTexto = `${nombres[0]} + ${nombres[1]} + 20`;
    descripcionEnvido = `${puntos} puntos de envido (${cartasUsadasTexto})`;
  } else {
    const cartaPrincipal = cartasUsadas[0];
    const valorNominal = obtenerValorEnvidoCarta(cartaPrincipal);
    cartasUsadasTexto = `${formatearNombreCarta(cartaPrincipal)} (valor ${valorNominal})`;
    descripcionEnvido = `${puntos} puntos (carta más alta, sin ligar palo)`;
  }

  const envido = Object.freeze({
    puntos,
    descripcion: descripcionEnvido,
    tieneEnvidoDePalo,
    cartasUsadasTexto,
  });

  const comparacionActiva =
    evaluacion.comparaciones.find((comp) => comp.carta.id === idActivo) ??
    evaluacion.comparaciones[0];

  const aQueMata = Object.freeze({
    cartaId: comparacionActiva.carta.id,
    cartaEtiqueta: formatearNombreCarta(comparacionActiva.carta),
    peso: obtenerPesoCarta(comparacionActiva.carta),
    mata: construirGrupoComparacion(comparacionActiva.mata, 'No mata a ninguna carta'),
    empata: construirGrupoComparacion(comparacionActiva.empata, 'No empata con ninguna carta'),
    pierde: construirGrupoComparacion(comparacionActiva.pierde, 'No pierde ante ninguna carta'),
  });

  return Object.freeze({
    cartas,
    envido,
    aQueMata,
  });
}

/**
 * Calcula las 3 cajas de fósforos (0..5) para el tramo activo de 15 puntos.
 * @param {number} puntos
 * @param {string} nombreEquipo
 * @param {'malas' | 'buenas'} zona
 */
export function construirCajasFosforos(puntos, nombreEquipo, zona) {
  const puntosTramo =
    puntos <= PUNTAJE_LIMITE_MALAS ? puntos : puntos - PUNTAJE_LIMITE_MALAS;

  return Object.freeze(
    [0, 1, 2].map((idx) => {
      const indice = idx + 1;
      const cantidad = Math.max(0, Math.min(5, puntosTramo - idx * 5));
      const unidad = cantidad === 1 ? 'fósforo' : 'fósforos';
      return Object.freeze({
        indice,
        cantidad,
        imagen: `/app/img/fosforo${cantidad}.png`,
        alt: `Caja ${indice} de ${nombreEquipo}: ${cantidad} ${unidad} en ${zona}`,
      });
    })
  );
}

/**
 * Construye el ModeloVistaAnotador accesible a partir de EstadoAnotador (0–30).
 * @param {import('../domain/scoreboard.js').EstadoAnotador} estadoAnotador
 */
export function construirVistaAnotador(estadoAnotador) {
  /** @type {Record<string, unknown>} */
  const equiposVM = {};

  for (const id of EQUIPOS) {
    const eq = estadoAnotador.equipos[id];
    const nombreVisible = NOMBRES_EQUIPO[id];
    const zona = clasificarZona(eq.puntos);
    const etiquetaZona =
      zona === 'malas'
        ? `Malas (${PUNTAJE_MINIMO}–${PUNTAJE_LIMITE_MALAS})`
        : `Buenas (${PUNTAJE_INICIO_BUENAS}–${PUNTAJE_MAXIMO})`;

    equiposVM[id] = Object.freeze({
      id,
      nombreVisible,
      puntos: eq.puntos,
      zona,
      etiquetaZona,
      gano: eq.gano,
      cajasFosforos: construirCajasFosforos(eq.puntos, nombreVisible, zona),
      puedeSumar: eq.puntos < PUNTAJE_MAXIMO,
      puedeRestar: eq.puntos > PUNTAJE_MINIMO,
    });
  }

  const ganador = estadoAnotador.ganador;
  const mensajeGanador = ganador
    ? `¡Ganó ${NOMBRES_EQUIPO[ganador]} (${PUNTAJE_MAXIMO} puntos)!`
    : null;

  return Object.freeze({
    nosotros: equiposVM.nosotros,
    ellos: equiposVM.ellos,
    ganador,
    mensajeGanador,
    puedeDeshacer: Boolean(estadoAnotador.puedeDeshacer),
  });
}
