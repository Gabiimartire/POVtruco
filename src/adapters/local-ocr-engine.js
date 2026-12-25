/**
 * @module adapters/local-ocr-engine
 * Implementación liviana y 100% local del puerto OcrEnginePort sobre Canvas 2D / ImageData.
 * 0 dependencias externas, 0 transmisión de frames fuera del dispositivo (ADR 0003).
 */

import { sanitizarTextoSeguro } from '../domain/index.js';

/**
 * @typedef {Readonly<{
 *   numero: unknown,
 *   palo: unknown,
 *   confianza?: number | null
 * }>} AlternativaCruda
 *
 * @typedef {Readonly<{
 *   numero: unknown,
 *   palo: unknown,
 *   confianza?: number | null,
 *   alternativas?: readonly AlternativaCruda[],
 *   textoCrudo?: string
 * }>} LecturaCrudaCarta
 *
 * @typedef {Readonly<{
 *   lecturas: readonly LecturaCrudaCarta[],
 *   advertencia?: string | null
 * }>} ResultadoOcrCrudo
 */

const PALOS_REFERENCIA = Object.freeze(['oro', 'copa', 'espada', 'basto']);
const NUMEROS_REFERENCIA = Object.freeze([1, 2, 3, 4, 5, 6, 7, 10, 11, 12]);

/**
 * Valida la estructura de un CuadroCamara sin mutar su buffer.
 * @param {unknown} cuadro
 * @returns {cuadro is { width: number, height: number, data: Uint8ClampedArray }}
 */
function esCuadroValido(cuadro) {
  if (!cuadro || typeof cuadro !== 'object') {
    return false;
  }
  const c = /** @type {any} */ (cuadro);
  if (
    !Number.isInteger(c.width) ||
    c.width <= 0 ||
    !Number.isInteger(c.height) ||
    c.height <= 0
  ) {
    return false;
  }
  if (!(c.data instanceof Uint8ClampedArray)) {
    return false;
  }
  return c.data.length === c.width * c.height * 4;
}

/**
 * Convierte un buffer RGBA a arreglo de luminancia (0..255) y calcula media y desvío estándar.
 * @param {Uint8ClampedArray} data
 * @param {number} totalPixeles
 */
function calcularEstadisticasGrises(data, totalPixeles) {
  const grises = new Float32Array(totalPixeles);
  let suma = 0;

  for (let i = 0; i < totalPixeles; i += 1) {
    const idx = i * 4;
    const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    grises[i] = lum;
    suma += lum;
  }

  const media = suma / totalPixeles;
  let varianza = 0;
  for (let i = 0; i < totalPixeles; i += 1) {
    const diff = grises[i] - media;
    varianza += diff * diff;
  }
  const desvio = Math.sqrt(varianza / totalPixeles);

  return { grises, media, desvio };
}

/**
 * Segmenta franjas horizontales brillantes correspondientes a posibles cartas sobre fondo oscuro.
 * @param {Float32Array} grises
 * @param {number} width
 * @param {number} height
 * @param {number} umbral
 * @returns {Array<{ xInicio: number, xFin: number, yInicio: number, yFin: number, proporcionBrillo: number }>}
 */
function segmentarRegionesCartas(grises, width, height, umbral) {
  const densidadColumna = new Float32Array(width);

  for (let x = 0; x < width; x += 1) {
    let claros = 0;
    for (let y = 0; y < height; y += 1) {
      if (grises[y * width + x] >= umbral) {
        claros += 1;
      }
    }
    densidadColumna[x] = claros / height;
  }

  const anchoMinimo = Math.max(2, Math.floor(width * 0.08));
  /** @type {Array<{ xInicio: number, xFin: number, yInicio: number, yFin: number, proporcionBrillo: number }>} */
  const regiones = [];
  let inicio = -1;

  for (let x = 0; x <= width; x += 1) {
    const activa = x < width && densidadColumna[x] >= 0.25;
    if (activa && inicio === -1) {
      inicio = x;
    } else if (!activa && inicio !== -1) {
      const fin = x - 1;
      const ancho = fin - inicio + 1;
      if (ancho >= anchoMinimo) {
        let yInicio = height;
        let yFin = -1;
        let clarosRegion = 0;

        for (let y = 0; y < height; y += 1) {
          let clarosFila = 0;
          for (let rx = inicio; rx <= fin; rx += 1) {
            if (grises[y * width + rx] >= umbral) {
              clarosFila += 1;
            }
          }
          if (clarosFila / ancho >= 0.25) {
            if (y < yInicio) yInicio = y;
            if (y > yFin) yFin = y;
          }
          clarosRegion += clarosFila;
        }

        if (yFin >= yInicio) {
          const area = ancho * (yFin - yInicio + 1);
          regiones.push({
            xInicio: inicio,
            xFin: fin,
            yInicio,
            yFin,
            proporcionBrillo: area > 0 ? clarosRegion / area : 0,
          });
        }
      }
      inicio = -1;
    }
  }

  return regiones;
}

/**
 * Estima rasgos básicos de palo y número de una región de carta en escala conservadora
 * (siempre por debajo de 0.85 para exigir confirmación explícita cuando no hay motor especializado).
 * @param {Uint8ClampedArray} data
 * @param {Float32Array} grises
 * @param {number} width
 * @param {{ xInicio: number, xFin: number, yInicio: number, yFin: number, proporcionBrillo: number }} region
 * @param {number} umbral
 */
function inferirRasgosRegion(data, grises, width, region, umbral) {
  let sumaR = 0;
  let sumaG = 0;
  let sumaB = 0;
  let pixelesTinta = 0;
  let pixelesEsquina = 0;
  let tintaEsquina = 0;

  const ancho = region.xFin - region.xInicio + 1;
  const alto = region.yFin - region.yInicio + 1;
  const esquinaXFin = region.xInicio + Math.max(1, Math.floor(ancho * 0.35));
  const esquinaYFin = region.yInicio + Math.max(1, Math.floor(alto * 0.3));

  for (let y = region.yInicio; y <= region.yFin; y += 1) {
    for (let x = region.xInicio; x <= region.xFin; x += 1) {
      const idxPixel = y * width + x;
      const esOscuro = grises[idxPixel] < umbral * 0.85;
      const enEsquina = x <= esquinaXFin && y <= esquinaYFin;

      if (enEsquina) {
        pixelesEsquina += 1;
        if (esOscuro) tintaEsquina += 1;
      }

      if (esOscuro) {
        const idx = idxPixel * 4;
        sumaR += data[idx];
        sumaG += data[idx + 1];
        sumaB += data[idx + 2];
        pixelesTinta += 1;
      }
    }
  }

  const densidadEsquina = pixelesEsquina > 0 ? tintaEsquina / pixelesEsquina : 0;
  const indiceNumero = Math.min(
    NUMEROS_REFERENCIA.length - 1,
    Math.floor(densidadEsquina * NUMEROS_REFERENCIA.length)
  );
  const numero = NUMEROS_REFERENCIA[indiceNumero];
  const numeroAlt = NUMEROS_REFERENCIA[(indiceNumero + 1) % NUMEROS_REFERENCIA.length];

  let palo = PALOS_REFERENCIA[0];
  let paloAlt = PALOS_REFERENCIA[1];

  if (pixelesTinta > 0) {
    const avgR = sumaR / pixelesTinta;
    const avgG = sumaG / pixelesTinta;
    const avgB = sumaB / pixelesTinta;

    if (avgR >= avgG && avgR > avgB + 15) {
      palo = avgG > avgB + 20 ? 'oro' : 'copa';
      paloAlt = palo === 'oro' ? 'copa' : 'oro';
    } else if (avgB >= avgR && avgB >= avgG) {
      palo = 'espada';
      paloAlt = 'basto';
    } else {
      palo = 'basto';
      paloAlt = 'espada';
    }
  }

  // Confianza conservadora acotada a [0.35, 0.65] para garantizar confirmación explícita en mesa real.
  const confianza = Number(
    Math.max(0.35, Math.min(0.65, 0.35 + region.proporcionBrillo * 0.25)).toFixed(2)
  );

  return Object.freeze({
    numero,
    palo,
    confianza,
    alternativas: Object.freeze([
      Object.freeze({
        numero: numeroAlt,
        palo,
        confianza: Number(Math.max(0.2, confianza - 0.08).toFixed(2)),
      }),
      Object.freeze({
        numero,
        palo: paloAlt,
        confianza: Number(Math.max(0.2, confianza - 0.1).toFixed(2)),
      }),
    ]),
    textoCrudo: sanitizarTextoSeguro(`${numero} ${palo}`, 64),
  });
}

/**
 * Crea el motor OCR local por defecto cumpliendo OcrEnginePort.
 * @param {{ nombre?: string }} [opciones]
 */
export function crearMotorOcrLocal(opciones = {}) {
  const nombre = sanitizarTextoSeguro(opciones?.nombre ?? 'local-canvas-2d', 64) || 'local-canvas-2d';

  /**
   * Analiza un cuadro RGBA localmente en memoria y devuelve lecturas crudas conservadoras.
   * @param {unknown} cuadro
   * @param {{ maxCandidatos?: number }} [opcionesReconocimiento]
   * @returns {Promise<ResultadoOcrCrudo>}
   */
  async function reconocerCuadro(cuadro, opcionesReconocimiento = {}) {
    if (!esCuadroValido(cuadro)) {
      return Object.freeze({
        lecturas: Object.freeze([]),
        advertencia: sanitizarTextoSeguro('Cuadro de cámara inválido o vacío.', 160),
      });
    }

    const maxCandidatos =
      Number.isInteger(opcionesReconocimiento?.maxCandidatos) &&
      opcionesReconocimiento.maxCandidatos > 0
        ? opcionesReconocimiento.maxCandidatos
        : 6;

    const totalPixeles = cuadro.width * cuadro.height;
    const { grises, media, desvio } = calcularEstadisticasGrises(cuadro.data, totalPixeles);

    if (media < 25 || desvio < 8) {
      return Object.freeze({
        lecturas: Object.freeze([]),
        advertencia: sanitizarTextoSeguro(
          'Poca luz o contraste insuficiente. Mejorá la iluminación o elegí tus cartas manualmente.',
          160
        ),
      });
    }

    const umbral = Math.max(40, Math.min(220, media + desvio * 0.35));
    const regiones = segmentarRegionesCartas(grises, cuadro.width, cuadro.height, umbral);

    if (regiones.length === 0) {
      return Object.freeze({
        lecturas: Object.freeze([]),
        advertencia: sanitizarTextoSeguro(
          'No se detectaron cartas claras en el encuadre. Reencuadrá o elegí manualmente.',
          160
        ),
      });
    }

    const lecturas = regiones
      .slice(0, maxCandidatos)
      .map((region) => inferirRasgosRegion(cuadro.data, grises, cuadro.width, region, umbral));

    return Object.freeze({
      lecturas: Object.freeze(lecturas),
      advertencia: null,
    });
  }

  return Object.freeze({
    nombre,
    esLocal: /** @type {const} */ (true),
    disponible: () => true,
    reconocerCuadro,
  });
}
