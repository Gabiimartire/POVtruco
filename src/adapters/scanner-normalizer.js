/**
 * @module adapters/scanner-normalizer
 * Normalización pura y validación estricta de lecturas OCR contra la baraja SSOT de 40 cartas
 * (src/domain/index.js) más políticas conservadoras de confirmación explícita.
 */

import { normalizarCarta, sanitizarTextoSeguro } from '../domain/index.js';

export const UMBRAL_CONFIANZA_DEFECTO = 0.85;
export const MARGEN_AMBIGUEDAD_DEFECTO = 0.15;

/**
 * @typedef {
 *   | 'confianza-baja'
 *   | 'confianza-ausente'
 *   | 'ambiguedad-candidatos'
 *   | 'mas-de-tres-cartas'
 *   | 'duplicado-detectado'
 *   | 'captura-parcial'
 *   | 'lecturas-invalidas-descartadas'
 * } MotivoRevision
 *
 * @typedef {Readonly<{
 *   carta: import('../domain/deck.js').Carta,
 *   cartaInput: Readonly<{ numero: number, palo: import('../domain/deck.js').Palo }>,
 *   confianza: number | null
 * }>} AlternativaValidada
 *
 * @typedef {Readonly<{
 *   carta: import('../domain/deck.js').Carta,
 *   cartaInput: Readonly<{ numero: number, palo: import('../domain/deck.js').Palo }>,
 *   confianza: number | null,
 *   requiereRevision: boolean,
 *   esAmbigua: boolean,
 *   alternativasValidas: readonly AlternativaValidada[],
 *   motivos: readonly MotivoRevision[],
 *   seleccionada: boolean,
 *   textoCrudo: string | null
 * }>} CandidatoCartaValidado
 *
 * @typedef {Readonly<{
 *   candidatos: readonly CandidatoCartaValidado[],
 *   descartadasInvalidas: number,
 *   duplicadosColapsados: number,
 *   excedeTresCartas: boolean,
 *   esCapturaParcial: boolean,
 *   requiereConfirmacionExplicita: boolean,
 *   motivosGlobales: readonly MotivoRevision[],
 *   vistaPreviaLista: boolean,
 *   advertencia: string | null
 * }>} ResultadoNormalizacionEscaner
 */

/**
 * Valida que una confianza numérica sea finita y esté en [0, 1]; si no, devuelve null.
 * @param {unknown} valor
 * @returns {number | null}
 */
function normalizarConfianza(valor) {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0 || valor > 1) {
    return null;
  }
  return valor;
}

/**
 * Valida un objeto { numero, palo } estrictamente contra MAZO_40 mediante normalizarCarta.
 * @param {unknown} entrada
 * @returns {import('../domain/deck.js').Carta | null}
 */
function validarCartaContraSSOT(entrada) {
  if (!entrada || typeof entrada !== 'object') {
    return null;
  }
  const obj = /** @type {any} */ (entrada);
  try {
    return normalizarCarta({ numero: obj.numero, palo: obj.palo });
  } catch {
    return null;
  }
}

/**
 * Construye un CartaInput congelado con tipos numéricos estrictos a partir de una Carta canónica.
 * @param {import('../domain/deck.js').Carta} carta
 */
function crearCartaInput(carta) {
  return Object.freeze({
    numero: carta.numero,
    palo: carta.palo,
  });
}

/**
 * Filtra y deduplica alternativas crudas contra MAZO_40 excluyendo la carta principal.
 * @param {unknown} alternativasCrudas
 * @param {string} idPrincipal
 * @returns {AlternativaValidada[]}
 */
function normalizarAlternativas(alternativasCrudas, idPrincipal) {
  if (!Array.isArray(alternativasCrudas)) {
    return [];
  }

  /** @type {AlternativaValidada[]} */
  const validas = [];
  const vistos = new Set([idPrincipal]);

  for (const alt of alternativasCrudas) {
    const cartaAlt = validarCartaContraSSOT(alt);
    if (!cartaAlt || vistos.has(cartaAlt.id)) {
      continue;
    }
    vistos.add(cartaAlt.id);
    validas.push(
      Object.freeze({
        carta: cartaAlt,
        cartaInput: crearCartaInput(cartaAlt),
        confianza: normalizarConfianza(/** @type {any} */ (alt)?.confianza),
      })
    );
  }

  return validas;
}

/**
 * Normaliza y valida ResultadoOcrCrudo contra la baraja SSOT de 40 cartas y evalúa
 * las reglas conservadoras de confirmación explícita.
 * @param {unknown} resultadoCrudo
 * @param {{ umbralConfianza?: number, margenAmbiguedad?: number }} [opciones]
 * @returns {ResultadoNormalizacionEscaner}
 */
export function normalizarLecturasEscaner(resultadoCrudo, opciones = {}) {
  const umbralConfianza =
    typeof opciones?.umbralConfianza === 'number' &&
    Number.isFinite(opciones.umbralConfianza) &&
    opciones.umbralConfianza >= 0 &&
    opciones.umbralConfianza <= 1
      ? opciones.umbralConfianza
      : UMBRAL_CONFIANZA_DEFECTO;

  const margenAmbiguedad =
    typeof opciones?.margenAmbiguedad === 'number' &&
    Number.isFinite(opciones.margenAmbiguedad) &&
    opciones.margenAmbiguedad >= 0 &&
    opciones.margenAmbiguedad <= 1
      ? opciones.margenAmbiguedad
      : MARGEN_AMBIGUEDAD_DEFECTO;

  const crudoObj =
    resultadoCrudo && typeof resultadoCrudo === 'object' ? /** @type {any} */ (resultadoCrudo) : {};
  const lecturas = Array.isArray(crudoObj.lecturas) ? crudoObj.lecturas : [];
  const advertenciaLimpia =
    typeof crudoObj.advertencia === 'string'
      ? sanitizarTextoSeguro(crudoObj.advertencia, 160) || null
      : null;

  let descartadasInvalidas = 0;
  let duplicadosColapsados = 0;

  /**
   * @type {Map<string, {
   *   carta: import('../domain/deck.js').Carta,
   *   confianza: number | null,
   *   alternativas: AlternativaValidada[],
   *   textoCrudo: string | null,
   *   tuvoDuplicado: boolean
   * }>}
   */
  const porCartaId = new Map();

  for (const lectura of lecturas) {
    const carta = validarCartaContraSSOT(lectura);
    if (!carta) {
      descartadasInvalidas += 1;
      continue;
    }

    const lecturaObj = /** @type {any} */ (lectura);
    const confianza = normalizarConfianza(lecturaObj.confianza);
    const alternativas = normalizarAlternativas(lecturaObj.alternativas, carta.id);
    const textoCrudo =
      typeof lecturaObj.textoCrudo === 'string'
        ? sanitizarTextoSeguro(lecturaObj.textoCrudo, 120) || null
        : null;

    const existente = porCartaId.get(carta.id);
    if (existente) {
      duplicadosColapsados += 1;
      existente.tuvoDuplicado = true;

      const scoreActual = existente.confianza === null ? -1 : existente.confianza;
      const scoreNuevo = confianza === null ? -1 : confianza;
      if (scoreNuevo > scoreActual) {
        existente.confianza = confianza;
        if (textoCrudo) {
          existente.textoCrudo = textoCrudo;
        }
      }

      const idsAlt = new Set([carta.id, ...existente.alternativas.map((a) => a.carta.id)]);
      for (const alt of alternativas) {
        if (!idsAlt.has(alt.carta.id)) {
          idsAlt.add(alt.carta.id);
          existente.alternativas.push(alt);
        }
      }
    } else {
      porCartaId.set(carta.id, {
        carta,
        confianza,
        alternativas,
        textoCrudo,
        tuvoDuplicado: false,
      });
    }
  }

  const entradas = [...porCartaId.values()];
  const excedeTresCartas = entradas.length > 3;
  const esCapturaParcial = entradas.length < 3;

  /** @type {Set<MotivoRevision>} */
  const motivosGlobalesSet = new Set();

  /** @type {CandidatoCartaValidado[]} */
  const candidatos = entradas.map((entrada) => {
    /** @type {MotivoRevision[]} */
    const motivos = [];

    if (entrada.confianza === null) {
      motivos.push('confianza-ausente');
      motivosGlobalesSet.add('confianza-ausente');
    } else if (entrada.confianza <= umbralConfianza) {
      motivos.push('confianza-baja');
      motivosGlobalesSet.add('confianza-baja');
    }

    const tieneAlternativas = entrada.alternativas.length >= 1;
    const brechaInsuficiente = entrada.alternativas.some(
      (alt) =>
        entrada.confianza !== null &&
        alt.confianza !== null &&
        Math.abs(entrada.confianza - alt.confianza) < margenAmbiguedad
    );
    const esAmbigua = tieneAlternativas || brechaInsuficiente;

    if (esAmbigua) {
      motivos.push('ambiguedad-candidatos');
      motivosGlobalesSet.add('ambiguedad-candidatos');
    }

    if (entrada.tuvoDuplicado) {
      motivos.push('duplicado-detectado');
      motivosGlobalesSet.add('duplicado-detectado');
    }

    const requiereRevision =
      entrada.confianza === null ||
      entrada.confianza <= umbralConfianza ||
      esAmbigua ||
      entrada.tuvoDuplicado;

    return Object.freeze({
      carta: entrada.carta,
      cartaInput: crearCartaInput(entrada.carta),
      confianza: entrada.confianza,
      requiereRevision,
      esAmbigua,
      alternativasValidas: Object.freeze([...entrada.alternativas]),
      motivos: Object.freeze(motivos),
      seleccionada: !excedeTresCartas,
      textoCrudo: entrada.textoCrudo,
    });
  });

  if (duplicadosColapsados > 0) {
    motivosGlobalesSet.add('duplicado-detectado');
  }
  if (excedeTresCartas) {
    motivosGlobalesSet.add('mas-de-tres-cartas');
  }
  if (esCapturaParcial) {
    motivosGlobalesSet.add('captura-parcial');
  }
  if (descartadasInvalidas > 0) {
    motivosGlobalesSet.add('lecturas-invalidas-descartadas');
  }

  const requiereConfirmacionExplicita =
    esCapturaParcial ||
    excedeTresCartas ||
    duplicadosColapsados > 0 ||
    candidatos.some((c) => c.requiereRevision);

  const vistaPreviaLista = candidatos.length === 3 && !requiereConfirmacionExplicita;

  return Object.freeze({
    candidatos: Object.freeze(candidatos),
    descartadasInvalidas,
    duplicadosColapsados,
    excedeTresCartas,
    esCapturaParcial,
    requiereConfirmacionExplicita,
    motivosGlobales: Object.freeze([...motivosGlobalesSet]),
    vistaPreviaLista,
    advertencia: advertenciaLimpia,
  });
}

/**
 * Extrae de forma defensiva entre 0 y 2 CartaInput válidas únicas para precarga en scanner-fallback.
 * Prioriza las cartas marcadas como seleccionadas y nunca devuelve duplicados ni cartas fuera de MAZO_40.
 * @param {readonly unknown[]} candidatos
 * @returns {readonly Readonly<{ numero: number, palo: import('../domain/deck.js').Palo }>[]}
 */
export function extraerCartasParaFallback(candidatos) {
  if (!Array.isArray(candidatos) || candidatos.length === 0) {
    return Object.freeze([]);
  }

  const ordenados = [
    ...candidatos.filter((c) => c && typeof c === 'object' && /** @type {any} */ (c).seleccionada === true),
    ...candidatos.filter((c) => !c || typeof c !== 'object' || /** @type {any} */ (c).seleccionada !== true),
  ];

  /** @type {Readonly<{ numero: number, palo: import('../domain/deck.js').Palo }>[]} */
  const resultado = [];
  const vistos = new Set();

  for (const item of ordenados) {
    if (resultado.length >= 2) {
      break;
    }
    const fuente =
      item && typeof item === 'object'
        ? (/** @type {any} */ (item).cartaInput ?? /** @type {any} */ (item).carta ?? item)
        : item;
    const canonica = validarCartaContraSSOT(fuente);
    if (!canonica || vistos.has(canonica.id)) {
      continue;
    }
    vistos.add(canonica.id);
    resultado.push(crearCartaInput(canonica));
  }

  return Object.freeze(resultado);
}
