/**
 * @module adapters/local-ocr-engine
 * Implementación 100% local del puerto OcrEnginePort sobre ImageData / Canvas 2D.
 * 0 dependencias externas, 0 primitivas de red, sin mutación del cuadro de entrada (ADR 0003).
 *
 * Pipeline por región:
 * 1. Detección de regiones de cartas (0..N) y extracción de cuadrilátero (esquinas).
 * 2. Corrección de perspectiva/orientación básica + normalización de contraste (sin colores fijos).
 * 3. Detección de marco interno y recorte de esquinas (ROI superior izquierda + inferior derecha).
 * 4. Reconocimiento desacoplado de valor (1..7, 10..12) y palo visual (oro, copa, espada, basto).
 * 5. Detector opcional de "pinta" (cortes en el marco junto al número) con tabla editable:
 *    - Coincidencia con alta confianza → refuerza confianza de palo.
 *    - Contradicción con clasificador visual → baja obligatoriamente a revisión explícita.
 *    - Ausencia de pinta → no penaliza ni bloquea.
 * 6. Abstención estricta ante ambigüedad o baja confianza (0 falsos positivos aceptados).
 * 7. Confirmación multi-frame opcional para estabilizar lecturas consecutivas.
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

const PALOS_VALIDOS = Object.freeze(['oro', 'copa', 'espada', 'basto']);
const NUMEROS_VALIDOS = Object.freeze([1, 2, 3, 4, 5, 6, 7, 10, 11, 12]);

/**
 * Tabla de mapeo editable por defecto para la "pinta" (cortes en el marco horizontal).
 * Puede sobreescribirse vía opciones.tablaPinta al instanciar el motor.
 */
export const TABLA_PINTA_DEFECTO = Object.freeze({
  0: 'oro',
  1: 'copa',
  2: 'espada',
  3: 'basto',
});

const RECT_W = 160;
const RECT_H = 240;
const DIGIT_W = 16;
const DIGIT_H = 24;

const UMBRAL_ACEPTACION = 0.85;
const TECHO_REVISION = 0.78;
const UMBRAL_PINTA_ALTA = 0.82;
const UMBRAL_PINTA_CONTRADICCION = 0.68;

/**
 * Prototipos vectoriales (16x24) para dígitos 0..7 en múltiples variantes tipográficas.
 * Se generan una sola vez en memoria (0 archivos externos, 0 dependencias).
 */
const PROTOTIPOS_DIGITOS = (() => {
  /**
   * Dibuja un trazo suave sobre un bitmap 16x24.
   * @param {Float32Array} buf
   * @param {number} x0
   * @param {number} y0
   * @param {number} x1
   * @param {number} y1
   * @param {number} radio
   */
  function trazarSegmento(buf, x0, y0, x1, y1, radio = 1.35) {
    const pasos = Math.max(12, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3));
    for (let s = 0; s <= pasos; s += 1) {
      const t = s / pasos;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      const minX = Math.max(0, Math.floor(cx - radio - 1));
      const maxX = Math.min(DIGIT_W - 1, Math.ceil(cx + radio + 1));
      const minY = Math.max(0, Math.floor(cy - radio - 1));
      const maxY = Math.min(DIGIT_H - 1, Math.ceil(cy + radio + 1));
      for (let y = minY; y <= maxY; y += 1) {
        for (let x = minX; x <= maxX; x += 1) {
          const d = Math.hypot(x - cx, y - cy);
          if (d <= radio) {
            const val = 1 - (d / (radio + 0.5)) * 0.35;
            const idx = y * DIGIT_W + x;
            if (val > buf[idx]) buf[idx] = val;
          }
        }
      }
    }
  }

  /**
   * Dibuja un arco elíptico aproximado por polilínea.
   */
  function trazarArco(buf, cx, cy, rx, ry, a0, a1, radio = 1.35) {
    const segs = 16;
    let px = cx + Math.cos(a0) * rx;
    let py = cy + Math.sin(a0) * ry;
    for (let i = 1; i <= segs; i += 1) {
      const a = a0 + ((a1 - a0) * i) / segs;
      const nx = cx + Math.cos(a) * rx;
      const ny = cy + Math.sin(a) * ry;
      trazarSegmento(buf, px, py, nx, ny, radio);
      px = nx;
      py = ny;
    }
  }

  /**
   * Normaliza un bitmap para similitud coseno.
   * @param {Float32Array} buf
   */
  function normalizarVec(buf) {
    let norm = 0;
    for (let i = 0; i < buf.length; i += 1) norm += buf[i] * buf[i];
    const inv = norm > 0 ? 1 / Math.sqrt(norm) : 0;
    const out = new Float32Array(buf.length);
    for (let i = 0; i < buf.length; i += 1) out[i] = buf[i] * inv;
    return out;
  }

  function crear(dibujar) {
    const buf = new Float32Array(DIGIT_W * DIGIT_H);
    dibujar(buf);
    return normalizarVec(buf);
  }

  const PI = Math.PI;
  return Object.freeze({
    0: Object.freeze([
      crear((b) => trazarArco(b, 7.5, 11.5, 5.2, 9.2, 0, PI * 2, 1.45)),
      crear((b) => {
        trazarSegmento(b, 3, 5, 3, 18, 1.4);
        trazarSegmento(b, 12, 5, 12, 18, 1.4);
        trazarArco(b, 7.5, 5, 4.5, 3.2, PI, PI * 2, 1.4);
        trazarArco(b, 7.5, 18, 4.5, 3.2, 0, PI, 1.4);
      }),
    ]),
    1: Object.freeze([
      crear((b) => {
        trazarSegmento(b, 8.5, 2, 8.5, 21, 1.6);
        trazarSegmento(b, 4.5, 6, 8.5, 2, 1.35);
      }),
      crear((b) => {
        trazarSegmento(b, 8, 2, 8, 21, 1.6);
        trazarSegmento(b, 4, 5, 8, 2, 1.3);
        trazarSegmento(b, 4.5, 21, 11.5, 21, 1.3);
      }),
      crear((b) => {
        trazarSegmento(b, 7.5, 2, 7.5, 21, 1.8);
      }),
    ]),
    2: Object.freeze([
      crear((b) => {
        trazarArco(b, 7.5, 6.8, 5, 4.5, PI * 1.05, PI * 2.15, 1.4);
        trazarSegmento(b, 12.2, 8.2, 3, 21, 1.45);
        trazarSegmento(b, 2.5, 21, 13, 21, 1.45);
      }),
      crear((b) => {
        trazarArco(b, 7.5, 7, 4.8, 4.5, PI, PI * 2.1, 1.4);
        trazarSegmento(b, 12, 9, 3.2, 20.5, 1.4);
        trazarSegmento(b, 2.5, 20.8, 13, 20.8, 1.5);
      }),
    ]),
    3: Object.freeze([
      crear((b) => {
        trazarArco(b, 7.2, 6.5, 4.8, 4.2, PI * 1.15, PI * 2.45, 1.4);
        trazarArco(b, 7.2, 16.5, 5.2, 4.8, -PI * 0.45, PI * 0.9, 1.4);
      }),
      crear((b) => {
        trazarSegmento(b, 3, 3, 12.5, 3, 1.4);
        trazarSegmento(b, 12.5, 3, 7, 10.5, 1.4);
        trazarArco(b, 7.5, 16.2, 5.2, 5, -PI * 0.5, PI * 0.9, 1.45);
      }),
    ]),
    4: Object.freeze([
      crear((b) => {
        trazarSegmento(b, 10.5, 2.5, 2.5, 15.5, 1.4);
        trazarSegmento(b, 2.5, 15.5, 13.5, 15.5, 1.45);
        trazarSegmento(b, 10.5, 2.5, 10.5, 21.5, 1.45);
      }),
      crear((b) => {
        trazarSegmento(b, 4, 2.5, 3, 14.5, 1.4);
        trazarSegmento(b, 3, 14.5, 13.5, 14.5, 1.45);
        trazarSegmento(b, 11, 2.5, 11, 21.5, 1.45);
      }),
    ]),
    5: Object.freeze([
      crear((b) => {
        trazarSegmento(b, 12.5, 3, 3.5, 3, 1.45);
        trazarSegmento(b, 3.5, 3, 3.2, 11, 1.45);
        trazarArco(b, 7.5, 15.8, 5.2, 5.4, -PI * 0.65, PI * 0.92, 1.45);
      }),
      crear((b) => {
        trazarSegmento(b, 12.5, 3, 4, 3, 1.4);
        trazarSegmento(b, 4, 3, 3.5, 10.5, 1.4);
        trazarSegmento(b, 3.5, 10.5, 9.5, 10.5, 1.35);
        trazarArco(b, 7.5, 16, 5, 5, -PI * 0.45, PI * 0.95, 1.4);
      }),
    ]),
    6: Object.freeze([
      crear((b) => {
        trazarArco(b, 8.5, 7, 5.2, 4.8, PI * 1.05, PI * 1.82, 1.4);
        trazarSegmento(b, 3.2, 7.5, 3.2, 16, 1.45);
        trazarArco(b, 7.8, 16, 4.8, 5.2, 0, PI * 2, 1.4);
      }),
      crear((b) => {
        trazarSegmento(b, 10.5, 2.5, 3.5, 12.5, 1.4);
        trazarArco(b, 7.8, 16, 4.8, 5, 0, PI * 2, 1.4);
      }),
    ]),
    7: Object.freeze([
      crear((b) => {
        trazarSegmento(b, 2.5, 3, 13, 3, 1.5);
        trazarSegmento(b, 13, 3, 5.5, 21.5, 1.5);
      }),
      crear((b) => {
        trazarSegmento(b, 2.5, 3, 13, 3, 1.5);
        trazarSegmento(b, 13, 3, 6.5, 21.5, 1.45);
        trazarSegmento(b, 5.5, 12, 11.5, 12, 1.2);
      }),
    ]),
  });
})();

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
 * Normaliza una tabla editable de pinta (0..3 -> palo válido).
 * @param {unknown} tablaEntrada
 * @returns {Readonly<Record<number, 'oro' | 'copa' | 'espada' | 'basto'>>}
 */
function normalizarTablaPinta(tablaEntrada) {
  if (!tablaEntrada || typeof tablaEntrada !== 'object') {
    return TABLA_PINTA_DEFECTO;
  }
  /** @type {Record<number, 'oro' | 'copa' | 'espada' | 'basto'>} */
  const resultado = { ...TABLA_PINTA_DEFECTO };
  for (const cortes of [0, 1, 2, 3]) {
    const candidato = /** @type {any} */ (tablaEntrada)[cortes];
    if (typeof candidato === 'string' && PALOS_VALIDOS.includes(candidato)) {
      resultado[cortes] = /** @type {'oro' | 'copa' | 'espada' | 'basto'} */ (candidato);
    }
  }
  return Object.freeze(resultado);
}

/**
 * Convierte RGBA a luminancia (0..255) y saturación relativa (0..1) + estadísticas globales.
 * @param {Uint8ClampedArray} data
 * @param {number} totalPixeles
 */
function calcularLuminanciaYEstadisticas(data, totalPixeles) {
  const grises = new Float32Array(totalPixeles);
  const saturacion = new Float32Array(totalPixeles);
  let suma = 0;

  for (let i = 0; i < totalPixeles; i += 1) {
    const idx = i * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    grises[i] = lum;
    suma += lum;

    const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
    saturacion[i] = maxC > 0 ? (maxC - minC) / maxC : 0;
  }

  const media = suma / totalPixeles;
  let varianza = 0;
  for (let i = 0; i < totalPixeles; i += 1) {
    const diff = grises[i] - media;
    varianza += diff * diff;
  }
  const desvio = Math.sqrt(varianza / totalPixeles);

  return { grises, saturacion, media, desvio };
}

/**
 * Calcula el umbral óptimo de Otsu sobre un arreglo de luminancia 0..255.
 * @param {Float32Array} grises
 * @returns {number}
 */
function calcularUmbralOtsu(grises) {
  const hist = new Int32Array(256);
  const n = grises.length;
  for (let i = 0; i < n; i += 1) {
    const v = grises[i] < 0 ? 0 : grises[i] > 255 ? 255 : Math.round(grises[i]);
    hist[v] += 1;
  }

  let sumaTotal = 0;
  for (let i = 0; i < 256; i += 1) {
    sumaTotal += i * hist[i];
  }

  let sumaFondo = 0;
  let pesoFondo = 0;
  let maxVar = -1;
  let umbral = 128;

  for (let t = 0; t < 256; t += 1) {
    pesoFondo += hist[t];
    if (pesoFondo === 0) continue;
    const pesoFrente = n - pesoFondo;
    if (pesoFrente === 0) break;

    sumaFondo += t * hist[t];
    const mediaFondo = sumaFondo / pesoFondo;
    const mediaFrente = (sumaTotal - sumaFondo) / pesoFrente;
    const diff = mediaFondo - mediaFrente;
    const varianzaEntre = pesoFondo * pesoFrente * diff * diff;

    if (varianzaEntre > maxVar) {
      maxVar = varianzaEntre;
      umbral = t;
    }
  }

  return umbral;
}

/**
 * Apertura morfológica 3x3 (erosión + dilatación) sobre máscara binaria para desconectar
 * puentes delgados de ruido o fondos claros.
 * @param {Uint8Array} mask
 * @param {number} width
 * @param {number} height
 * @param {number} radio
 */
function aperturaMorfologica(mask, width, height, radio = 1) {
  const n = width * height;
  const erosion = new Uint8Array(n);
  const salida = new Uint8Array(n);

  for (let y = radio; y < height - radio; y += 1) {
    for (let x = radio; x < width - radio; x += 1) {
      let ok = 1;
      for (let dy = -radio; dy <= radio && ok; dy += 1) {
        const fila = (y + dy) * width;
        for (let dx = -radio; dx <= radio; dx += 1) {
          if (!mask[fila + x + dx]) {
            ok = 0;
            break;
          }
        }
      }
      erosion[y * width + x] = ok;
    }
  }

  for (let y = radio; y < height - radio; y += 1) {
    for (let x = radio; x < width - radio; x += 1) {
      let ok = 0;
      for (let dy = -radio; dy <= radio && !ok; dy += 1) {
        const fila = (y + dy) * width;
        for (let dx = -radio; dx <= radio; dx += 1) {
          if (erosion[fila + x + dx]) {
            ok = 1;
            break;
          }
        }
      }
      salida[y * width + x] = ok;
    }
  }

  return salida;
}

/**
 * Segmentación por franjas horizontales para cuadros pequeños/sintéticos (< 120px de ancho).
 * @param {Float32Array} grises
 * @param {number} width
 * @param {number} height
 * @param {number} umbral
 */
function segmentarFranjasPequenas(grises, width, height, umbral) {
  const densidadColumna = new Float32Array(width);
  for (let x = 0; x < width; x += 1) {
    let claros = 0;
    for (let y = 0; y < height; y += 1) {
      if (grises[y * width + x] >= umbral) claros += 1;
    }
    densidadColumna[x] = claros / height;
  }

  const anchoMinimo = Math.max(2, Math.floor(width * 0.08));
  /** @type {Array<{ minX: number, maxX: number, minY: number, maxY: number, quad: Array<[number, number]>, bajaResolucion: boolean }>} */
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
        let minY = height;
        let maxY = -1;
        for (let y = 0; y < height; y += 1) {
          let clarosFila = 0;
          for (let rx = inicio; rx <= fin; rx += 1) {
            if (grises[y * width + rx] >= umbral) clarosFila += 1;
          }
          if (clarosFila / ancho >= 0.25) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
        if (maxY >= minY) {
          regiones.push({
            minX: inicio,
            maxX: fin,
            minY,
            maxY,
            quad: [
              [inicio, minY],
              [fin, minY],
              [fin, maxY],
              [inicio, maxY],
            ],
            bajaResolucion: true,
          });
        }
      }
      inicio = -1;
    }
  }

  return regiones;
}

/**
 * Ajuste lineal robusto (tipo Theil-Sen sobre muestra acotada) de v = a * t + b.
 * Inmune a dedos, esquinas redondeadas o brillos aislados.
 * @param {Array<[number, number]>} pts
 */
function ajustarLineaRobusta(pts) {
  if (pts.length < 4) return null;
  const paso = Math.max(1, Math.floor(pts.length / 22));
  /** @type {Array<[number, number]>} */
  const sub = [];
  for (let i = 0; i < pts.length; i += paso) sub.push(pts[i]);

  /** @type {number[]} */
  const pendientes = [];
  for (let i = 0; i < sub.length; i += 1) {
    for (let j = i + 1; j < sub.length; j += 1) {
      const dt = sub[j][0] - sub[i][0];
      if (Math.abs(dt) >= 4) {
        pendientes.push((sub[j][1] - sub[i][1]) / dt);
      }
    }
  }
  if (pendientes.length === 0) return null;
  pendientes.sort((x, y) => x - y);
  const a = pendientes[Math.floor(pendientes.length / 2)];
  const interceptos = sub.map(([t, v]) => v - a * t).sort((x, y) => x - y);
  const b = interceptos[Math.floor(interceptos.length / 2)];
  return { a, b };
}

/**
 * Interseca x = ax*y + bx con y = ay*x + by.
 * @param {{ a: number, b: number }} lineaX
 * @param {{ a: number, b: number }} lineaY
 * @returns {[number, number]}
 */
function intersecarLineasXY(lineaX, lineaY) {
  const denom = 1 - lineaX.a * lineaY.a;
  if (Math.abs(denom) < 1e-6) return [0, 0];
  const x = (lineaX.a * lineaY.b + lineaX.b) / denom;
  const y = lineaY.a * x + lineaY.b;
  return [x, y];
}

/**
 * Estima las 4 esquinas (TL, TR, BR, BL) de una componente de carta ajustando
 * las 4 rectas de sus bordes (robusto frente a esquinas redondeadas y dedos).
 * @param {Int32Array} pixeles
 * @param {number} count
 * @param {number} width
 * @param {number} height
 * @param {{ minX: number, maxX: number, minY: number, maxY: number }} bbox
 * @returns {Array<[number, number]>}
 */
function estimarQuadComponente(pixeles, count, width, height, bbox) {
  const bw = bbox.maxX - bbox.minX + 1;
  const bh = bbox.maxY - bbox.minY + 1;

  // Mapas de extremos por fila y columna para esta componente específica
  const minXPorFila = new Int32Array(bh).fill(width);
  const maxXPorFila = new Int32Array(bh).fill(-1);
  const minYPorCol = new Int32Array(bw).fill(height);
  const maxYPorCol = new Int32Array(bw).fill(-1);

  for (let i = 0; i < count; i += 1) {
    const p = pixeles[i];
    const x = p % width;
    const y = (p - x) / width;
    const ry = y - bbox.minY;
    const rx = x - bbox.minX;
    if (x < minXPorFila[ry]) minXPorFila[ry] = x;
    if (x > maxXPorFila[ry]) maxXPorFila[ry] = x;
    if (y < minYPorCol[rx]) minYPorCol[rx] = y;
    if (y > maxYPorCol[rx]) maxYPorCol[rx] = y;
  }

  /** @type {Array<[number, number]>} */
  const izqPts = [];
  /** @type {Array<[number, number]>} */
  const derPts = [];
  const ry0 = Math.floor(bh * 0.15);
  const ry1 = Math.floor(bh * 0.85);
  for (let ry = ry0; ry <= ry1; ry += 1) {
    if (maxXPorFila[ry] - minXPorFila[ry] >= 16) {
      const y = bbox.minY + ry;
      izqPts.push([y, minXPorFila[ry]]);
      derPts.push([y, maxXPorFila[ry]]);
    }
  }

  /** @type {Array<[number, number]>} */
  const supPts = [];
  /** @type {Array<[number, number]>} */
  const infPts = [];
  const rx0 = Math.floor(bw * 0.15);
  const rx1 = Math.floor(bw * 0.85);
  for (let rx = rx0; rx <= rx1; rx += 1) {
    if (maxYPorCol[rx] - minYPorCol[rx] >= 16) {
      const x = bbox.minX + rx;
      supPts.push([x, minYPorCol[rx]]);
      infPts.push([x, maxYPorCol[rx]]);
    }
  }

  const lIzq = ajustarLineaRobusta(izqPts);
  const lDer = ajustarLineaRobusta(derPts);
  const lSup = ajustarLineaRobusta(supPts);
  const lInf = ajustarLineaRobusta(infPts);

  if (lIzq && lDer && lSup && lInf) {
    const clampPt = ([x, y]) => [
      Math.max(0, Math.min(width - 1, x)),
      Math.max(0, Math.min(height - 1, y)),
    ];
    const tl = clampPt(intersecarLineasXY(lIzq, lSup));
    const tr = clampPt(intersecarLineasXY(lDer, lSup));
    const br = clampPt(intersecarLineasXY(lDer, lInf));
    const bl = clampPt(intersecarLineasXY(lIzq, lInf));
    if (tr[0] - tl[0] >= 16 && bl[1] - tl[1] >= 16) {
      return [tl, tr, br, bl];
    }
  }

  return [
    [bbox.minX, bbox.minY],
    [bbox.maxX, bbox.minY],
    [bbox.maxX, bbox.maxY],
    [bbox.minX, bbox.maxY],
  ];
}

/**
 * Si una región ancha agrupa varias cartas adyacentes (ej. 2 o 3 cartas en abanico/fila),
 * busca valles verticales pronunciados para dividirlas en sub-regiones.
 * @param {Uint8Array} mask
 * @param {number} width
 * @param {{ minX: number, maxX: number, minY: number, maxY: number, quad: Array<[number, number]>, bajaResolucion: boolean }} region
 */
function dividirRegionSiAgrupaCartas(mask, width, region) {
  const bw = region.maxX - region.minX + 1;
  const bh = region.maxY - region.minY + 1;
  if (bw <= bh * 1.12 || bw < 80) {
    return [region];
  }

  const perfil = new Float32Array(bw);
  for (let dx = 0; dx < bw; dx += 1) {
    const x = region.minX + dx;
    let activos = 0;
    for (let y = region.minY; y <= region.maxY; y += 1) {
      if (mask[y * width + x]) activos += 1;
    }
    perfil[dx] = activos / bh;
  }

  // Buscar cortes en zonas donde la densidad cae por debajo de 0.22
  const subRegiones = [];
  let inicio = -1;
  const anchoMinSub = Math.max(24, Math.floor(bh * 0.35));

  for (let dx = 0; dx <= bw; dx += 1) {
    const activo = dx < bw && perfil[dx] >= 0.22;
    if (activo && inicio === -1) {
      inicio = dx;
    } else if (!activo && inicio !== -1) {
      const fin = dx - 1;
      if (fin - inicio + 1 >= anchoMinSub) {
        const sx0 = region.minX + inicio;
        const sx1 = region.minX + fin;
        subRegiones.push({
          minX: sx0,
          maxX: sx1,
          minY: region.minY,
          maxY: region.maxY,
          quad: [
            [sx0, region.minY],
            [sx1, region.minY],
            [sx1, region.maxY],
            [sx0, region.maxY],
          ],
          bajaResolucion: false,
        });
      }
      inicio = -1;
    }
  }

  return subRegiones.length >= 2 ? subRegiones : [region];
}

/**
 * Etapa 1: Detecta regiones candidatas de cartas en el cuadro con sus esquinas (quad).
 * @param {Float32Array} grises
 * @param {Float32Array} saturacion
 * @param {number} width
 * @param {number} height
 * @param {number} media
 * @param {number} desvio
 */
function detectarRegionesCartas(grises, saturacion, width, height, media, desvio) {
  if (width < 120 || height < 80) {
    const umbralSimple = Math.max(40, Math.min(220, media + desvio * 0.35));
    return segmentarFranjasPequenas(grises, width, height, umbralSimple);
  }

  const n = width * height;
  const otsu = calcularUmbralOtsu(grises);
  const umbralClaro = Math.max(95, Math.min(210, otsu * 0.94));

  // El papel de la carta es claro y acromático (baja saturación) respecto a mano/mesa/madera.
  const maskCruda = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) {
    if (grises[i] >= umbralClaro && saturacion[i] < 0.22) {
      maskCruda[i] = 1;
    }
  }

  const radio = width >= 180 ? 2 : 1;
  const mask = aperturaMorfologica(maskCruda, width, height, radio);

  const visitado = new Uint8Array(n);
  const cola = new Int32Array(n);
  const pixelesComp = new Int32Array(n);

  /** @type {Array<{ minX: number, maxX: number, minY: number, maxY: number, quad: Array<[number, number]>, area: number, bajaResolucion: boolean }>} */
  const candidatas = [];

  for (let i = 0; i < n; i += 1) {
    if (!mask[i] || visitado[i]) continue;

    let head = 0;
    let tail = 0;
    cola[tail++] = i;
    visitado[i] = 1;

    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    let count = 0;

    while (head < tail) {
      const p = cola[head++];
      pixelesComp[count++] = p;
      const x = p % width;
      const y = (p - x) / width;

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      if (x > 0 && mask[p - 1] && !visitado[p - 1]) {
        visitado[p - 1] = 1;
        cola[tail++] = p - 1;
      }
      if (x + 1 < width && mask[p + 1] && !visitado[p + 1]) {
        visitado[p + 1] = 1;
        cola[tail++] = p + 1;
      }
      if (y > 0 && mask[p - width] && !visitado[p - width]) {
        visitado[p - width] = 1;
        cola[tail++] = p - width;
      }
      if (y + 1 < height && mask[p + width] && !visitado[p + width]) {
        visitado[p + width] = 1;
        cola[tail++] = p + width;
      }
    }

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const areaBox = bw * bh;
    const areaFrac = areaBox / n;
    const solidez = count / areaBox;

    // Filtrar ruido pequeño o manchas muy dispersas
    if (areaFrac >= 0.035 && bw >= 32 && bh >= 42 && solidez >= 0.32) {
      const quad = estimarQuadComponente(pixelesComp, count, width, height, {
        minX,
        maxX,
        minY,
        maxY,
      });
      const regionBase = {
        minX,
        maxX,
        minY,
        maxY,
        quad,
        area: areaBox,
        bajaResolucion: false,
      };
      const divididas = dividirRegionSiAgrupaCartas(mask, width, regionBase);
      for (const sub of divididas) {
        candidatas.push({
          ...sub,
          area: (sub.maxX - sub.minX + 1) * (sub.maxY - sub.minY + 1),
        });
      }
    }
  }

  // Ordenar de izquierda a derecha para estabilidad de orden de lecturas; descartar falsos fondos pequeños si hay cartas dominantes
  if (candidatas.length === 0) {
    const umbralRespaldo = Math.max(40, Math.min(220, media + desvio * 0.35));
    return segmentarFranjasPequenas(grises, width, height, umbralRespaldo);
  }

  const maxArea = Math.max(...candidatas.map((c) => c.area));
  const filtradas = candidatas
    .filter((c) => c.area >= maxArea * 0.22)
    .sort((a, b) => a.minX - b.minX);

  return filtradas;
}

/**
 * Etapa 2: Rectifica un cuadrilátero (TL, TR, BR, BL) a una carta vertical canónica (120x180)
 * con interpolación bilineal, corrigiendo inclinación/perspectiva básica y orientación horizontal.
 * @param {Float32Array} grises
 * @param {number} width
 * @param {number} height
 * @param {Array<[number, number]>} quad
 */
function rectificarCartaDesdeQuad(grises, width, height, quad) {
  let [tl, tr, br, bl] = quad;

  // Verificar si la carta está acostada (landscape) y rotar 90° a orientación vertical (portrait)
  const anchoTop = Math.hypot(tr[0] - tl[0], tr[1] - tl[1]);
  const altoIzq = Math.hypot(bl[0] - tl[0], bl[1] - tl[1]);
  if (anchoTop > altoIzq * 1.15) {
    [tl, tr, br, bl] = [bl, tl, tr, br];
  }

  const rect = new Float32Array(RECT_W * RECT_H);
  for (let y = 0; y < RECT_H; y += 1) {
    const v = y / (RECT_H - 1);
    const lx = tl[0] + (bl[0] - tl[0]) * v;
    const ly = tl[1] + (bl[1] - tl[1]) * v;
    const rx = tr[0] + (br[0] - tr[0]) * v;
    const ry = tr[1] + (br[1] - tr[1]) * v;

    for (let x = 0; x < RECT_W; x += 1) {
      const u = x / (RECT_W - 1);
      const sx = lx + (rx - lx) * u;
      const sy = ly + (ry - ly) * u;

      const x0 = Math.max(0, Math.min(width - 1, Math.floor(sx)));
      const y0 = Math.max(0, Math.min(height - 1, Math.floor(sy)));
      const x1 = Math.min(width - 1, x0 + 1);
      const y1 = Math.min(height - 1, y0 + 1);
      const fx = sx - x0;
      const fy = sy - y0;

      const v00 = grises[y0 * width + x0];
      const v10 = grises[y0 * width + x1];
      const v01 = grises[y1 * width + x0];
      const v11 = grises[y1 * width + x1];

      rect[y * RECT_W + x] =
        v00 * (1 - fx) * (1 - fy) +
        v10 * fx * (1 - fy) +
        v01 * (1 - fx) * fy +
        v11 * fx * fy;
    }
  }

  return normalizarContrastePercentil(rect);
}

/**
 * Normalización robusta de contraste por percentiles [p2, p98] -> [0, 255].
 * @param {Float32Array} buf
 */
function normalizarContrastePercentil(buf) {
  const hist = new Int32Array(256);
  const n = buf.length;
  for (let i = 0; i < n; i += 1) {
    const v = buf[i] < 0 ? 0 : buf[i] > 255 ? 255 : Math.round(buf[i]);
    hist[v] += 1;
  }

  const metaBajo = Math.floor(n * 0.02);
  const metaAlto = Math.floor(n * 0.98);
  let acum = 0;
  let pBajo = 0;
  let pAlto = 255;

  for (let i = 0; i < 256; i += 1) {
    acum += hist[i];
    if (acum >= metaBajo) {
      pBajo = i;
      break;
    }
  }
  acum = 0;
  for (let i = 0; i < 256; i += 1) {
    acum += hist[i];
    if (acum >= metaAlto) {
      pAlto = i;
      break;
    }
  }

  const rango = Math.max(1, pAlto - pBajo);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const norm = ((buf[i] - pBajo) / rango) * 255;
    out[i] = norm < 0 ? 0 : norm > 255 ? 255 : norm;
  }
  return out;
}

/**
 * Binarización adaptativa local usando imagen integral (1 = tinta oscura, 0 = papel claro).
 * @param {Float32Array} gray
 * @param {number} w
 * @param {number} h
 * @param {number} radio
 * @param {number} offset
 */
function binarizarAdaptativa(gray, w, h, radio = 9, offset = 24) {
  const integral = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let filaSuma = 0;
    const rowOff = (y + 1) * (w + 1);
    const prevOff = y * (w + 1);
    for (let x = 0; x < w; x += 1) {
      filaSuma += gray[y * w + x];
      integral[rowOff + x + 1] = integral[prevOff + x + 1] + filaSuma;
    }
  }

  const bin = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const y0 = Math.max(0, y - radio);
    const y1 = Math.min(h - 1, y + radio);
    for (let x = 0; x < w; x += 1) {
      const x0 = Math.max(0, x - radio);
      const x1 = Math.min(w - 1, x + radio);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const suma =
        integral[(y1 + 1) * (w + 1) + (x1 + 1)] -
        integral[y0 * (w + 1) + (x1 + 1)] -
        integral[(y1 + 1) * (w + 1) + x0] +
        integral[y0 * (w + 1) + x0];
      const mediaLocal = suma / area;
      if (gray[y * w + x] < mediaLocal - offset && gray[y * w + x] < 175) {
        bin[y * w + x] = 1;
      }
    }
  }

  return bin;
}

/**
 * Detecta el marco rectangular negro interno de la baraja española (si existe).
 * @param {Uint8Array} bin
 */
function detectarMarcoInterno(bin) {
  const buscarLineaH = (yMin, yMax) => {
    let mejorY = -1;
    let mejorDens = 0;
    for (let y = yMin; y <= yMax; y += 1) {
      let osc = 0;
      for (let x = 14; x < RECT_W - 14; x += 1) {
        if (bin[y * RECT_W + x]) osc += 1;
      }
      const dens = osc / (RECT_W - 28);
      if (dens > mejorDens) {
        mejorDens = dens;
        mejorY = y;
      }
    }
    return { y: mejorY, densidad: mejorDens };
  };

  const buscarLineaV = (xMin, xMax) => {
    let mejorX = -1;
    let mejorDens = 0;
    for (let x = xMin; x <= xMax; x += 1) {
      let osc = 0;
      for (let y = 20; y < RECT_H - 20; y += 1) {
        if (bin[y * RECT_W + x]) osc += 1;
      }
      const dens = osc / (RECT_H - 40);
      if (dens > mejorDens) {
        mejorDens = dens;
        mejorX = x;
      }
    }
    return { x: mejorX, densidad: mejorDens };
  };

  const top = buscarLineaH(6, 30);
  const bottom = buscarLineaH(RECT_H - 31, RECT_H - 7);
  const left = buscarLineaV(6, 28);
  const right = buscarLineaV(RECT_W - 29, RECT_W - 7);

  const tieneMarco =
    top.densidad >= 0.2 &&
    bottom.densidad >= 0.2 &&
    left.densidad >= 0.3 &&
    right.densidad >= 0.3;

  return {
    tieneMarco,
    yTop: top.densidad >= 0.18 ? top.y : 14,
    yBottom: bottom.densidad >= 0.18 ? bottom.y : RECT_H - 15,
    xLeft: left.densidad >= 0.25 ? left.x : 12,
    xRight: right.densidad >= 0.25 ? right.x : RECT_W - 13,
    densidadTop: top.densidad,
    densidadBottom: bottom.densidad,
  };
}

/**
 * Rota 180° un buffer binario de tamaño w*h (para leer la esquina inferior derecha igual que la superior izquierda).
 * @param {Uint8Array} bin
 * @param {number} w
 * @param {number} h
 */
function rotarBinario180(bin, w, h) {
  const n = w * h;
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) {
    out[i] = bin[n - 1 - i];
  }
  return out;
}

/**
 * Cuenta huecos internos cerrados (topología) de un bitmap binario de componente de dígito.
 * @param {Uint8Array} bin
 * @param {number} w
 * @param {number} h
 */
function contarHuecosDigito(bin, w, h) {
  // Padding de 1px de fondo alrededor para flood-fill desde el exterior
  const pw = w + 2;
  const ph = h + 2;
  const vis = new Uint8Array(pw * ph);
  const cola = new Int32Array(pw * ph);

  const esTinta = (px, py) => {
    if (px <= 0 || px > w || py <= 0 || py > h) return false;
    return bin[(py - 1) * w + (px - 1)] === 1;
  };

  // Flood-fill exterior desde (0, 0)
  let head = 0;
  let tail = 0;
  cola[tail++] = 0;
  vis[0] = 1;
  while (head < tail) {
    const p = cola[head++];
    const x = p % pw;
    const y = (p - x) / pw;
    if (x > 0 && !vis[p - 1] && !esTinta(x - 1, y)) { vis[p - 1] = 1; cola[tail++] = p - 1; }
    if (x + 1 < pw && !vis[p + 1] && !esTinta(x + 1, y)) { vis[p + 1] = 1; cola[tail++] = p + 1; }
    if (y > 0 && !vis[p - pw] && !esTinta(x, y - 1)) { vis[p - pw] = 1; cola[tail++] = p - pw; }
    if (y + 1 < ph && !vis[p + pw] && !esTinta(x, y + 1)) { vis[p + pw] = 1; cola[tail++] = p + pw; }
  }

  let huecos = 0;
  let sumaYCentroHueco = 0;
  for (let py = 1; py <= h; py += 1) {
    for (let px = 1; px <= w; px += 1) {
      const idx = py * pw + px;
      if (vis[idx] || esTinta(px, py)) continue;
      let hHead = 0;
      let hTail = 0;
      cola[hTail++] = idx;
      vis[idx] = 1;
      let areaHueco = 0;
      let sumY = 0;
      while (hHead < hTail) {
        const p = cola[hHead++];
        const x = p % pw;
        const y = (p - x) / pw;
        areaHueco += 1;
        sumY += (y - 1) / Math.max(1, h - 1);
        if (x > 0 && !vis[p - 1] && !esTinta(x - 1, y)) { vis[p - 1] = 1; cola[hTail++] = p - 1; }
        if (x + 1 < pw && !vis[p + 1] && !esTinta(x + 1, y)) { vis[p + 1] = 1; cola[hTail++] = p + 1; }
        if (y > 0 && !vis[p - pw] && !esTinta(x, y - 1)) { vis[p - pw] = 1; cola[hTail++] = p - pw; }
        if (y + 1 < ph && !vis[p + pw] && !esTinta(x, y + 1)) { vis[p + pw] = 1; cola[hTail++] = p + pw; }
      }
      if (areaHueco >= 3) {
        huecos += 1;
        sumaYCentroHueco += sumY / areaHueco;
      }
    }
  }

  return {
    huecos,
    centroY: huecos > 0 ? sumaYCentroHueco / huecos : 0.5,
  };
}

/**
 * Clasifica una componente binaria recortada contra los dígitos permitidos (0..7)
 * combinando similitud coseno con prototipos suavizados y rasgos estructurales.
 * @param {Uint8Array} roiBin
 * @param {number} roiW
 * @param {{ minX: number, maxX: number, minY: number, maxY: number }} comp
 * @param {readonly number[]} digitosPermitidos
 */
function clasificarDigitoComponente(roiBin, roiW, comp, digitosPermitidos) {
  const cw = comp.maxX - comp.minX + 1;
  const ch = comp.maxY - comp.minY + 1;
  const aspect = cw / Math.max(1, ch);

  // Recortar componente pura y redimensionar a 16x24
  const crop = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y += 1) {
    for (let x = 0; x < cw; x += 1) {
      crop[y * cw + x] = roiBin[(comp.minY + y) * roiW + (comp.minX + x)];
    }
  }

  const topo = contarHuecosDigito(crop, cw, ch);

  // Redimensionar a DIGIT_W x DIGIT_H preservando margen horizontal en dígitos estrechos (como '1')
  const raw = new Float32Array(DIGIT_W * DIGIT_H);
  const targetW = aspect < 0.45 ? Math.max(6, Math.round(DIGIT_H * aspect * 1.15)) : DIGIT_W;
  const offX = Math.floor((DIGIT_W - targetW) / 2);
  for (let y = 0; y < DIGIT_H; y += 1) {
    const sy = Math.min(ch - 1, Math.floor((y / DIGIT_H) * ch));
    for (let x = 0; x < targetW; x += 1) {
      const sx = Math.min(cw - 1, Math.floor((x / targetW) * cw));
      raw[y * DIGIT_W + (offX + x)] = crop[sy * cw + sx];
    }
  }

  const smooth = new Float32Array(DIGIT_W * DIGIT_H);
  let norm = 0;
  for (let y = 0; y < DIGIT_H; y += 1) {
    for (let x = 0; x < DIGIT_W; x += 1) {
      let s = raw[y * DIGIT_W + x] * 4;
      let peso = 4;
      if (x > 0) { s += raw[y * DIGIT_W + x - 1]; peso += 1; }
      if (x + 1 < DIGIT_W) { s += raw[y * DIGIT_W + x + 1]; peso += 1; }
      if (y > 0) { s += raw[(y - 1) * DIGIT_W + x]; peso += 1; }
      if (y + 1 < DIGIT_H) { s += raw[(y + 1) * DIGIT_W + x]; peso += 1; }
      const v = s / peso;
      smooth[y * DIGIT_W + x] = v;
      norm += v * v;
    }
  }
  const invNorm = norm > 0 ? 1 / Math.sqrt(norm) : 0;
  for (let i = 0; i < smooth.length; i += 1) smooth[i] *= invNorm;

  // Distribución de tinta por zonas (rasgos estructurales invariantes de tipografía)
  let tintaTop = 0;
  let tintaBot = 0;
  let tintaMid = 0;
  let tintaUL = 0;
  let tintaUR = 0;
  let tintaLL = 0;
  let tintaLR = 0;
  for (let y = 0; y < DIGIT_H; y += 1) {
    for (let x = 0; x < DIGIT_W; x += 1) {
      const v = raw[y * DIGIT_W + x];
      if (y < 8) tintaTop += v;
      else if (y < 16) tintaMid += v;
      else tintaBot += v;

      if (y >= 4 && y < 12) {
        if (x < 6) tintaUL += v;
        else if (x >= 10) tintaUR += v;
      } else if (y >= 12 && y < 20) {
        if (x < 6) tintaLL += v;
        else if (x >= 10) tintaLR += v;
      }
    }
  }
  const tintaTotal = Math.max(1, tintaTop + tintaMid + tintaBot);
  const ratioTop = tintaTop / tintaTotal;
  const ratioBot = tintaBot / tintaTotal;
  const ratioUL = tintaUL / tintaTotal;
  const ratioUR = tintaUR / tintaTotal;
  const ratioLL = tintaLL / tintaTotal;
  const ratioLR = tintaLR / tintaTotal;

  /** @type {Array<{ digito: number, score: number }>} */
  const scores = [];

  for (const d of digitosPermitidos) {
    const protos = PROTOTIPOS_DIGITOS[/** @type {keyof typeof PROTOTIPOS_DIGITOS} */ (d)];
    let bestCos = 0;
    for (const proto of protos) {
      let dot = 0;
      for (let i = 0; i < proto.length; i += 1) {
        dot += smooth[i] * proto[i];
      }
      if (dot > bestCos) bestCos = dot;
    }

    let ajuste = 0;
    // Prior de relación de aspecto para el dígito '1'
    if (d === 1) {
      if (aspect < 0.48) ajuste += 0.14;
      else if (aspect > 0.68) ajuste -= 0.16;
    } else if (aspect < 0.34) {
      ajuste -= 0.15;
    }

    // Priors topológicos (huecos cerrados)
    if (d === 0) {
      if (topo.huecos === 1 && topo.centroY > 0.28 && topo.centroY < 0.72) ajuste += 0.14;
      else if (topo.huecos === 0) ajuste -= 0.12;
    } else if (d === 6) {
      if (topo.huecos === 1 && topo.centroY >= 0.48) ajuste += 0.13;
      else if (topo.huecos === 0) ajuste -= 0.08;
    } else if (d === 4) {
      if (topo.huecos === 1) ajuste += 0.06;
    } else if (d === 1 || d === 2 || d === 3 || d === 5 || d === 7) {
      if (topo.huecos >= 1) ajuste -= 0.09;
    }

    // Invariantes zonales universales entre 3, 5, 2, 7
    if (d === 3) {
      if (ratioUR > ratioUL + 0.06 && ratioTop >= 0.25 && ratioBot >= 0.25) ajuste += 0.05;
      if (ratioUL > ratioUR + 0.05) ajuste -= 0.09;
    } else if (d === 5) {
      if (ratioUL > ratioUR + 0.05) ajuste += 0.06;
      if (ratioUR > ratioUL + 0.06) ajuste -= 0.09;
    } else if (d === 2) {
      if (ratioBot >= 0.34) ajuste += 0.04;
    } else if (d === 7) {
      if (ratioTop > ratioBot + 0.06) ajuste += 0.08;
      else if (ratioBot > ratioTop + 0.04) ajuste -= 0.1;
    }

    scores.push({
      digito: d,
      score: Math.max(0, Math.min(1, bestCos + ajuste)),
    });
  }

  scores.sort((a, b) => b.score - a.score);
  return scores;
}

/**
 * Extrae y clasifica el valor (1..7, 10..12) desde la esquina superior izquierda de un mapa binario.
 * @param {Uint8Array} bin
 * @param {{ xLeft: number, yTop: number }} marco
 */
function leerValorEsquinaSuperiorIzquierda(bin, marco) {
  const x0 = Math.max(2, marco.xLeft + 3);
  const y0 = Math.max(2, marco.yTop + 3);
  const roiW = Math.min(44, RECT_W - x0 - 4);
  const roiH = Math.min(44, RECT_H - y0 - 4);
  if (roiW < 12 || roiH < 12) {
    return null;
  }

  const roiBin = new Uint8Array(roiW * roiH);
  for (let y = 0; y < roiH; y += 1) {
    for (let x = 0; x < roiW; x += 1) {
      roiBin[y * roiW + x] = bin[(y0 + y) * RECT_W + (x0 + x)];
    }
  }

  // Componentes conexas de tinta dentro de la esquina ROI
  const vis = new Uint8Array(roiW * roiH);
  const cola = new Int32Array(roiW * roiH);
  /** @type {Array<{ minX: number, maxX: number, minY: number, maxY: number, area: number, w: number, h: number }>} */
  const comps = [];

  for (let i = 0; i < roiW * roiH; i += 1) {
    if (!roiBin[i] || vis[i]) continue;
    let head = 0;
    let tail = 0;
    cola[tail++] = i;
    vis[i] = 1;
    let minX = roiW;
    let maxX = 0;
    let minY = roiH;
    let maxY = 0;
    let area = 0;

    while (head < tail) {
      const p = cola[head++];
      const x = p % roiW;
      const y = (p - x) / roiW;
      area += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      if (x > 0 && roiBin[p - 1] && !vis[p - 1]) { vis[p - 1] = 1; cola[tail++] = p - 1; }
      if (x + 1 < roiW && roiBin[p + 1] && !vis[p + 1]) { vis[p + 1] = 1; cola[tail++] = p + 1; }
      if (y > 0 && roiBin[p - roiW] && !vis[p - roiW]) { vis[p - roiW] = 1; cola[tail++] = p - roiW; }
      if (y + 1 < roiH && roiBin[p + roiW] && !vis[p + roiW]) { vis[p + roiW] = 1; cola[tail++] = p + roiW; }
    }

    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    // Descartar motas de suciedad pequeñas y artefactos de borde/ilustración
    const tocaBordeInferior = maxY >= roiH - 1 && h > 26;
    const tocaBordeDerecho = maxX >= roiW - 1 && w > 26;
    if (area >= 8 && h >= 10 && h <= 34 && w >= 2 && w <= 28 && !tocaBordeInferior && !tocaBordeDerecho) {
      comps.push({ minX, maxX, minY, maxY, area, w, h });
    }
  }

  if (comps.length === 0) {
    return null;
  }

  // Elegir la componente principal de índice más cercana a la esquina superior izquierda
  comps.sort((a, b) => (a.minY + a.minX * 0.8) - (b.minY + b.minX * 0.8));
  const principal = comps[0];

  // Buscar un posible segundo dígito alineado horizontalmente a la derecha (10, 11, 12)
  const segundo = comps.find(
    (c) =>
      c !== principal &&
      c.minX >= principal.maxX - 1 &&
      c.minX <= principal.maxX + 10 &&
      Math.abs(c.minY - principal.minY) <= 6 &&
      Math.abs(c.h - principal.h) <= 7
  );

  if (segundo) {
    // 2 dígitos: el izquierdo debe ser '1' y el derecho ∈ {0, 1, 2}
    const resIzq = clasificarDigitoComponente(roiBin, roiW, principal, [1, 7]);
    const resDer = clasificarDigitoComponente(roiBin, roiW, segundo, [0, 1, 2]);
    const scoreUno = resIzq.find((r) => r.digito === 1)?.score ?? 0;

    const candidatos = resDer.map((r) => ({
      numero: 10 + r.digito,
      score: Number((scoreUno * 0.35 + r.score * 0.65).toFixed(4)),
    }));
    candidatos.sort((a, b) => b.score - a.score);

    const top1 = candidatos[0];
    const top2 = candidatos[1] ?? { numero: 10, score: 0 };
    return {
      numero: top1.numero,
      score: top1.score,
      margen: Number(Math.max(0, top1.score - top2.score).toFixed(4)),
      alternativas: candidatos.slice(1, 3),
    };
  }

  // 1 dígito ∈ {1..7}
  const res = clasificarDigitoComponente(roiBin, roiW, principal, [1, 2, 3, 4, 5, 6, 7]);
  const top1 = res[0];
  const top2 = res[1] ?? { digito: 1, score: 0 };
  return {
    numero: top1.digito,
    score: Number(top1.score.toFixed(4)),
    margen: Number(Math.max(0, top1.score - top2.score).toFixed(4)),
    alternativas: res.slice(1, 3).map((r) => ({ numero: r.digito, score: Number(r.score.toFixed(4)) })),
  };
}

/**
 * Etapa 4a: Reconocimiento desacoplado del valor combinando esquina superior izquierda
 * y esquina inferior derecha rotada 180°.
 * @param {Uint8Array} bin
 * @param {{ xLeft: number, yTop: number, xRight: number, yBottom: number }} marco
 */
function reconocerValorDesacoplado(bin, marco) {
  const lecturaTL = leerValorEsquinaSuperiorIzquierda(bin, {
    xLeft: marco.xLeft,
    yTop: marco.yTop,
  });

  const bin180 = rotarBinario180(bin, RECT_W, RECT_H);
  const lecturaBR = leerValorEsquinaSuperiorIzquierda(bin180, {
    xLeft: RECT_W - 1 - marco.xRight,
    yTop: RECT_H - 1 - marco.yBottom,
  });

  if (!lecturaTL && !lecturaBR) {
    return {
      numero: 1,
      confianza: 0.3,
      margen: 0,
      alternativas: [{ numero: 7, confianza: 0.25 }],
      detectado: false,
    };
  }

  if (lecturaTL && lecturaBR) {
    if (lecturaTL.numero === lecturaBR.numero) {
      // Acuerdo entre ambas esquinas: refuerza confianza y margen cuando la similitud es sólida
      const base = Math.max(lecturaTL.score, lecturaBR.score);
      const media = (lecturaTL.score + lecturaBR.score) / 2;
      const margenCombinado = Math.max(lecturaTL.margen, lecturaBR.margen) + 0.05;
      const bonusAcuerdo = media >= 0.66 && margenCombinado >= 0.09 ? 0.2 : 0.08;
      const confianza = Math.min(0.96, media * 0.5 + base * 0.5 + bonusAcuerdo);
      return {
        numero: lecturaTL.numero,
        confianza: Number(confianza.toFixed(3)),
        margen: Number(margenCombinado.toFixed(3)),
        alternativas: lecturaTL.alternativas.map((a) => ({
          numero: a.numero,
          confianza: Number(Math.min(confianza - 0.05, a.score).toFixed(3)),
        })),
        detectado: true,
      };
    }

    // Desacuerdo entre esquinas: elegir la de mayor score pero bajar confianza para exigir revisión
    const mejor = lecturaTL.score >= lecturaBR.score ? lecturaTL : lecturaBR;
    const otra = mejor === lecturaTL ? lecturaBR : lecturaTL;
    const brecha = mejor.score - otra.score;
    const confianza = brecha >= 0.22
      ? Math.min(0.84, mejor.score * 0.92)
      : Math.min(0.72, mejor.score * 0.8);

    return {
      numero: mejor.numero,
      confianza: Number(confianza.toFixed(3)),
      margen: Number(Math.max(0, brecha).toFixed(3)),
      alternativas: [
        { numero: otra.numero, confianza: Number(Math.min(confianza - 0.02, otra.score).toFixed(3)) },
        ...mejor.alternativas.slice(0, 1).map((a) => ({
          numero: a.numero,
          confianza: Number(Math.min(confianza - 0.05, a.score).toFixed(3)),
        })),
      ],
      detectado: true,
    };
  }

  // Solo una esquina legible (ej. dedo tapando una esquina)
  const unica = /** @type {NonNullable<typeof lecturaTL>} */ (lecturaTL ?? lecturaBR);
  const confianza = Math.min(0.93, unica.score * 0.96);
  return {
    numero: unica.numero,
    confianza: Number(confianza.toFixed(3)),
    margen: unica.margen,
    alternativas: unica.alternativas.map((a) => ({
      numero: a.numero,
      confianza: Number(Math.min(confianza - 0.04, a.score).toFixed(3)),
    })),
    detectado: true,
  };
}

/**
 * Etapa 4b: Reconocimiento visual desacoplado de palo (oro, copa, espada, basto)
 * usando rasgos geométricos y de gradientes (sin depender de colores RGB fijos).
 * @param {Float32Array} rectGray
 * @param {Uint8Array} bin
 * @param {{ xLeft: number, xRight: number, yTop: number, yBottom: number }} marco
 */
function reconocerPaloVisual(rectGray, bin, marco) {
  const x0 = Math.max(12, marco.xLeft + 10);
  const x1 = Math.min(RECT_W - 13, marco.xRight - 10);
  const y0 = Math.max(24, marco.yTop + 20);
  const y1 = Math.min(RECT_H - 25, marco.yBottom - 20);
  const iw = x1 - x0 + 1;
  const ih = y1 - y0 + 1;

  if (iw < 20 || ih < 20) {
    return {
      palo: 'oro',
      confianza: 0.35,
      margen: 0,
      alternativas: [{ palo: 'copa', confianza: 0.32 }],
    };
  }

  // 1. Histograma de orientaciones de gradiente (Sobel en escala de grises normalizada)
  let eVert = 0; // |Gx| fuerte -> bordes verticales (espada)
  let eHoriz = 0; // |Gy| fuerte -> bordes horizontales (copa)
  let eDiag = 0; // |Gx| ~ |Gy| -> bordes diagonales/curvos (oro, basto)

  for (let y = y0 + 1; y < y1; y += 1) {
    for (let x = x0 + 1; x < x1; x += 1) {
      const gx =
        -rectGray[(y - 1) * RECT_W + (x - 1)] +
        rectGray[(y - 1) * RECT_W + (x + 1)] -
        2 * rectGray[y * RECT_W + (x - 1)] +
        2 * rectGray[y * RECT_W + (x + 1)] -
        rectGray[(y + 1) * RECT_W + (x - 1)] +
        rectGray[(y + 1) * RECT_W + (x + 1)];
      const gy =
        -rectGray[(y - 1) * RECT_W + (x - 1)] -
        2 * rectGray[(y - 1) * RECT_W + x] -
        rectGray[(y - 1) * RECT_W + (x + 1)] +
        rectGray[(y + 1) * RECT_W + (x - 1)] +
        2 * rectGray[(y + 1) * RECT_W + x] +
        rectGray[(y + 1) * RECT_W + (x + 1)];

      const ax = Math.abs(gx);
      const ay = Math.abs(gy);
      const mag = ax + ay;
      if (mag < 40) continue;

      if (ax > ay * 1.45) eVert += mag;
      else if (ay > ax * 1.45) eHoriz += mag;
      else eDiag += mag;
    }
  }

  const eTotal = Math.max(1, eVert + eHoriz + eDiag);
  const fracVert = eVert / eTotal;
  const fracHoriz = eHoriz / eTotal;
  const fracDiag = eDiag / eTotal;

  // 2. Rachas verticales continuas de tinta (espadas/bastos tienen mayor elongación vertical)
  let maxRachaV = 0;
  let rachasLargasV = 0;
  let pixTinta = 0;
  for (let x = x0; x <= x1; x += 1) {
    let racha = 0;
    for (let y = y0; y <= y1; y += 1) {
      if (bin[y * RECT_W + x]) {
        racha += 1;
        pixTinta += 1;
        if (racha > maxRachaV) maxRachaV = racha;
      } else {
        if (racha >= ih * 0.38) rachasLargasV += 1;
        racha = 0;
      }
    }
    if (racha >= ih * 0.38) rachasLargasV += 1;
  }

  const densidadTinta = pixTinta / (iw * ih);
  const spanV = maxRachaV / ih;

  // Puntuaciones desacopladas por geometría (calibradas conservadoramente para no generar FP)
  const scoreEspada =
    0.42 +
    Math.max(0, (fracVert - 0.36) * 1.35) +
    Math.max(0, (spanV - 0.45) * 0.35) +
    (rachasLargasV >= 4 ? 0.08 : 0) -
    Math.max(0, (fracHoriz - 0.36) * 0.5);

  const scoreCopa =
    0.42 +
    Math.max(0, (fracHoriz - 0.34) * 1.25) +
    (spanV < 0.45 ? 0.06 : -0.05) -
    Math.max(0, (fracVert - 0.44) * 0.5);

  const scoreOro =
    0.42 +
    Math.max(0, (fracDiag - 0.34) * 1.15) +
    Math.max(0, 0.12 - Math.abs(fracVert - fracHoriz) * 0.8) +
    (spanV < 0.5 ? 0.05 : -0.05);

  const scoreBasto =
    0.42 +
    Math.max(0, (fracDiag - 0.32) * 0.85) +
    Math.max(0, (fracVert - 0.3) * 0.45) +
    (densidadTinta > 0.28 && spanV >= 0.42 ? 0.1 : 0);

  const ranking = [
    { palo: /** @type {const} */ ('espada'), score: Math.max(0.2, Math.min(0.84, scoreEspada)) },
    { palo: /** @type {const} */ ('copa'), score: Math.max(0.2, Math.min(0.84, scoreCopa)) },
    { palo: /** @type {const} */ ('oro'), score: Math.max(0.2, Math.min(0.84, scoreOro)) },
    { palo: /** @type {const} */ ('basto'), score: Math.max(0.2, Math.min(0.84, scoreBasto)) },
  ].sort((a, b) => b.score - a.score);

  const top1 = ranking[0];
  const top2 = ranking[1];
  const margen = Math.max(0, top1.score - top2.score);

  return {
    palo: top1.palo,
    confianza: Number(top1.score.toFixed(3)),
    margen: Number(margen.toFixed(3)),
    alternativas: ranking.slice(1, 3).map((r) => ({
      palo: r.palo,
      confianza: Number(r.score.toFixed(3)),
    })),
  };
}

/**
 * Analiza una banda horizontal del marco (superior o inferior) para contar cortes de "pinta".
 * @param {Uint8Array} bin
 * @param {number} yLinea
 * @param {number} xInicio
 * @param {number} xFin
 */
function analizarCortesBandaPinta(bin, yLinea, xInicio, xFin) {
  const ancho = xFin - xInicio + 1;
  if (ancho < 30 || yLinea < 3 || yLinea >= RECT_H - 3) {
    return null;
  }

  // Perfil de presencia de trazo del marco en yLinea ± 2 (evita tocar la ilustración interior)
  const perfil = new Uint8Array(ancho);
  let pixActivos = 0;
  for (let dx = 0; dx < ancho; dx += 1) {
    const x = xInicio + dx;
    let hayTinta = 0;
    for (let dy = -2; dy <= 2; dy += 1) {
      if (bin[(yLinea + dy) * RECT_W + x]) {
        hayTinta = 1;
        break;
      }
    }
    perfil[dx] = hayTinta;
    pixActivos += hayTinta;
  }

  const densidad = pixActivos / ancho;
  if (densidad < 0.18) {
    return null;
  }

  // Cerrar micro-huecos de 1-2px (polvo/desgaste en la línea)
  const limpio = new Uint8Array(perfil);
  for (let i = 1; i < ancho - 1; i += 1) {
    if (!limpio[i] && limpio[i - 1] && limpio[i + 1]) {
      limpio[i] = 1;
    }
  }
  for (let i = 1; i < ancho - 2; i += 1) {
    if (!limpio[i] && !limpio[i + 1] && limpio[i - 1] && limpio[i + 2]) {
      limpio[i] = 1;
      limpio[i + 1] = 1;
    }
  }

  // Extraer segmentos oscuros continuos (mínimo 4px de longitud)
  /** @type {Array<{ inicio: number, fin: number, largo: number }>} */
  const segmentos = [];
  let segInicio = -1;
  for (let i = 0; i <= ancho; i += 1) {
    const on = i < ancho && limpio[i] === 1;
    if (on && segInicio === -1) {
      segInicio = i;
    } else if (!on && segInicio !== -1) {
      const largo = i - segInicio;
      if (largo >= 4) {
        segmentos.push({ inicio: segInicio, fin: i - 1, largo });
      }
      segInicio = -1;
    }
  }

  if (segmentos.length === 0) {
    return null;
  }

  // Contar cortes (huecos >= 4px entre segmentos oscuros consecutivos)
  let cortes = 0;
  for (let i = 1; i < segmentos.length; i += 1) {
    const hueco = segmentos[i].inicio - segmentos[i - 1].fin - 1;
    if (hueco >= 4) {
      cortes += 1;
    }
  }

  if (cortes < 0 || cortes > 3) {
    return null;
  }

  // Verificar que los segmentos cubran bien el ancho esperado del marco
  const cobertura = segmentos.reduce((acc, s) => acc + s.largo, 0) / ancho;
  if (cobertura < 0.16) {
    return null;
  }

  return { cortes, cobertura, densidad };
}

/**
 * Etapa 5: Detector opcional de "pinta" (marcas/cortes en el marco junto al número).
 * Si no hay marco claro, devuelve presente: false (no penaliza ni bloquea).
 * @param {Uint8Array} bin
 * @param {{ tieneMarco: boolean, xLeft: number, xRight: number, yTop: number, yBottom: number }} marco
 * @param {Readonly<Record<number, 'oro' | 'copa' | 'espada' | 'basto'>>} tablaPinta
 */
function detectarPinta(bin, marco, tablaPinta) {
  if (!marco.tieneMarco) {
    return Object.freeze({
      presente: false,
      cortes: null,
      palo: null,
      confianza: 0,
    });
  }

  const xInicio = marco.xLeft + 3;
  const xFin = marco.xRight - 3;

  const sup = analizarCortesBandaPinta(bin, marco.yTop, xInicio, xFin);
  const inf = analizarCortesBandaPinta(bin, marco.yBottom, xInicio, xFin);

  if (!sup && !inf) {
    return Object.freeze({
      presente: false,
      cortes: null,
      palo: null,
      confianza: 0,
    });
  }

  if (sup && inf) {
    if (sup.cortes === inf.cortes) {
      const palo = tablaPinta[sup.cortes] ?? null;
      if (!palo) {
        return Object.freeze({ presente: false, cortes: null, palo: null, confianza: 0 });
      }
      const conf = Math.min(0.96, 0.88 + Math.min(sup.cobertura, inf.cobertura) * 0.1);
      return Object.freeze({
        presente: true,
        cortes: sup.cortes,
        palo,
        confianza: Number(conf.toFixed(3)),
      });
    }

    // Desacuerdo entre marco superior e inferior -> señal de pinta incierta (baja confianza)
    const elegido = sup.cobertura >= inf.cobertura ? sup : inf;
    const palo = tablaPinta[elegido.cortes] ?? null;
    return Object.freeze({
      presente: Boolean(palo),
      cortes: elegido.cortes,
      palo,
      confianza: 0.52,
    });
  }

  // Solo un marco legible (ej. dedo tapando el otro extremo)
  const unico = /** @type {NonNullable<typeof sup>} */ (sup ?? inf);
  const palo = tablaPinta[unico.cortes] ?? null;
  if (!palo) {
    return Object.freeze({ presente: false, cortes: null, palo: null, confianza: 0 });
  }
  return Object.freeze({
    presente: true,
    cortes: unico.cortes,
    palo,
    confianza: Number(Math.min(0.84, 0.72 + unico.cobertura * 0.14).toFixed(3)),
  });
}

/**
 * Combina el clasificador visual de palo con el detector opcional de pinta:
 * - Si la pinta aparece con alta confianza y coincide con el palo visual, sube confianza.
 * - Si contradice al clasificador visual, baja a revisión explícita (nunca acepta a ciegas).
 * - Si no está presente, no penaliza ni bloquea.
 * @param {{ palo: 'oro' | 'copa' | 'espada' | 'basto', confianza: number, margen: number, alternativas: Array<{ palo: 'oro' | 'copa' | 'espada' | 'basto', confianza: number }> }} visual
 * @param {Readonly<{ presente: boolean, cortes: number | null, palo: 'oro' | 'copa' | 'espada' | 'basto' | null, confianza: number }>} pinta
 */
export function combinarPaloYPinta(visual, pinta) {
  if (!pinta || !pinta.presente || !pinta.palo) {
    return Object.freeze({
      palo: visual.palo,
      confianza: visual.confianza,
      margen: visual.margen,
      contradiccionPinta: false,
      reforzadoPorPinta: false,
      alternativas: Object.freeze(visual.alternativas),
    });
  }

  // Caso 1: Coincidencia con alta confianza -> refuerza la confianza del palo
  if (pinta.palo === visual.palo && pinta.confianza >= UMBRAL_PINTA_ALTA) {
    const confianzaReforzada = Math.min(0.97, Math.max(visual.confianza, pinta.confianza) + 0.05);
    return Object.freeze({
      palo: visual.palo,
      confianza: Number(confianzaReforzada.toFixed(3)),
      margen: Number(Math.max(visual.margen + 0.12, 0.22).toFixed(3)),
      contradiccionPinta: false,
      reforzadoPorPinta: true,
      alternativas: Object.freeze(visual.alternativas),
    });
  }

  // Caso 2: Coincidencia con confianza moderada -> leve refuerzo sin forzar aceptación
  if (pinta.palo === visual.palo) {
    const conf = Math.min(0.84, Math.max(visual.confianza, pinta.confianza) + 0.02);
    return Object.freeze({
      palo: visual.palo,
      confianza: Number(conf.toFixed(3)),
      margen: Number(Math.max(visual.margen, 0.1).toFixed(3)),
      contradiccionPinta: false,
      reforzadoPorPinta: false,
      alternativas: Object.freeze(visual.alternativas),
    });
  }

  // Caso 3: Contradicción entre pinta y clasificador visual -> baja obligatoriamente a revisión explícita
  if (pinta.confianza >= UMBRAL_PINTA_CONTRADICCION) {
    const paloPrincipal = pinta.confianza > visual.confianza + 0.15 ? pinta.palo : visual.palo;
    const paloContrario = paloPrincipal === pinta.palo ? visual.palo : pinta.palo;
    const confBajada = Math.min(0.68, Math.min(visual.confianza, pinta.confianza) * 0.9);

    const alts = [
      { palo: paloContrario, confianza: Number(Math.max(0.2, confBajada - 0.04).toFixed(3)) },
      ...visual.alternativas.filter((a) => a.palo !== paloPrincipal && a.palo !== paloContrario).slice(0, 1),
    ];

    return Object.freeze({
      palo: paloPrincipal,
      confianza: Number(confBajada.toFixed(3)),
      margen: 0.04,
      contradiccionPinta: true,
      reforzadoPorPinta: false,
      alternativas: Object.freeze(alts),
    });
  }

  // Pinta de muy baja confianza que difiere: mantener palo visual sin penalizar por encima de revisión
  return Object.freeze({
    palo: visual.palo,
    confianza: Number(Math.min(TECHO_REVISION, visual.confianza).toFixed(3)),
    margen: visual.margen,
    contradiccionPinta: false,
    reforzadoPorPinta: false,
    alternativas: Object.freeze(visual.alternativas),
  });
}

/**
 * Fallback conservador para regiones de muy baja resolución (ej. pruebas sintéticas 90x40).
 * Siempre mantiene confianza <= 0.65 para exigir confirmación explícita.
 * @param {Float32Array} grises
 * @param {number} width
 * @param {{ minX: number, maxX: number, minY: number, maxY: number }} region
 */
function inferirRegionBajaResolucion(grises, width, region) {
  const ancho = region.maxX - region.minX + 1;
  const alto = region.maxY - region.minY + 1;
  const esqXFin = region.minX + Math.max(1, Math.floor(ancho * 0.35));
  const esqYFin = region.minY + Math.max(1, Math.floor(alto * 0.3));

  let sumaLum = 0;
  let total = 0;
  for (let y = region.minY; y <= region.maxY; y += 1) {
    for (let x = region.minX; x <= region.maxX; x += 1) {
      sumaLum += grises[y * width + x];
      total += 1;
    }
  }
  const umbral = total > 0 ? (sumaLum / total) * 0.85 : 120;

  let pixEsq = 0;
  let tintaEsq = 0;
  for (let y = region.minY; y <= esqYFin; y += 1) {
    for (let x = region.minX; x <= esqXFin; x += 1) {
      pixEsq += 1;
      if (grises[y * width + x] < umbral) tintaEsq += 1;
    }
  }

  const dens = pixEsq > 0 ? tintaEsq / pixEsq : 0;
  const idxNum = Math.min(NUMEROS_VALIDOS.length - 1, Math.floor(dens * NUMEROS_VALIDOS.length));
  const numero = NUMEROS_VALIDOS[idxNum];
  const numeroAlt = NUMEROS_VALIDOS[(idxNum + 1) % NUMEROS_VALIDOS.length];
  const confianza = 0.55;

  return Object.freeze({
    numero,
    palo: 'oro',
    confianza,
    alternativas: Object.freeze([
      Object.freeze({ numero: numeroAlt, palo: 'oro', confianza: 0.45 }),
      Object.freeze({ numero, palo: 'copa', confianza: 0.42 }),
    ]),
    textoCrudo: sanitizarTextoSeguro(`${numero} oro`, 64),
  });
}

/**
 * Analiza una región de carta completa a través del pipeline por región.
 * @param {Float32Array} grises
 * @param {number} width
 * @param {number} height
 * @param {{ minX: number, maxX: number, minY: number, maxY: number, quad: Array<[number, number]>, bajaResolucion?: boolean }} region
 * @param {{ usarPinta: boolean, tablaPinta: Readonly<Record<number, 'oro' | 'copa' | 'espada' | 'basto'>> }} config
 */
function analizarRegionCarta(grises, width, height, region, config) {
  if (region.bajaResolucion) {
    return inferirRegionBajaResolucion(grises, width, region);
  }

  const rectGray = rectificarCartaDesdeQuad(grises, width, height, region.quad);
  const bin = binarizarAdaptativa(rectGray, RECT_W, RECT_H, 11, 16);
  const marco = detectarMarcoInterno(bin);

  const valorRes = reconocerValorDesacoplado(bin, marco);
  const paloVisual = reconocerPaloVisual(rectGray, bin, marco);
  const pintaRes = config.usarPinta
    ? detectarPinta(bin, marco, config.tablaPinta)
    : Object.freeze({ presente: false, cortes: null, palo: null, confianza: 0 });

  const paloFinal = combinarPaloYPinta(paloVisual, pintaRes);

  // Abstención estricta: solo supera 0.85 si valor Y palo son inequívocos, sin contradicción de pinta
  const valorSeguro = valorRes.detectado && valorRes.confianza > UMBRAL_ACEPTACION && valorRes.margen >= 0.1;
  const paloSeguro =
    !paloFinal.contradiccionPinta &&
    paloFinal.confianza > UMBRAL_ACEPTACION &&
    paloFinal.margen >= 0.12;

  let confianza = Math.min(valorRes.confianza, paloFinal.confianza);
  /** @type {Array<AlternativaCruda>} */
  const alternativas = [];

  if (valorSeguro && paloSeguro) {
    confianza = Number(Math.min(0.97, confianza).toFixed(2));
  } else {
    // Abstención estricta: mantener <= TECHO_REVISION y exponer alternativas para confirmación explícita
    confianza = Number(Math.max(0.25, Math.min(TECHO_REVISION, confianza)).toFixed(2));

    if (valorRes.alternativas.length > 0 && (!valorSeguro || valorRes.margen < 0.15)) {
      const altV = valorRes.alternativas[0];
      if (altV.numero !== valorRes.numero) {
        alternativas.push(
          Object.freeze({
            numero: altV.numero,
            palo: paloFinal.palo,
            confianza: Number(Math.max(0.2, Math.min(confianza - 0.04, altV.confianza)).toFixed(2)),
          })
        );
      }
    }

    if (paloFinal.alternativas.length > 0 && (!paloSeguro || paloFinal.contradiccionPinta)) {
      const altP = paloFinal.alternativas[0];
      if (altP.palo !== paloFinal.palo) {
        alternativas.push(
          Object.freeze({
            numero: valorRes.numero,
            palo: altP.palo,
            confianza: Number(Math.max(0.2, Math.min(confianza - 0.03, altP.confianza)).toFixed(2)),
          })
        );
      }
    }
  }

  const etiquetaPinta = pintaRes.presente
    ? paloFinal.contradiccionPinta
      ? ' [pinta-conflicto]'
      : paloFinal.reforzadoPorPinta
        ? ' [pinta-ok]'
        : ''
    : '';

  return Object.freeze({
    numero: valorRes.numero,
    palo: paloFinal.palo,
    confianza,
    alternativas: Object.freeze(alternativas),
    textoCrudo: sanitizarTextoSeguro(`${valorRes.numero} ${paloFinal.palo}${etiquetaPinta}`, 64),
  });
}

/**
 * Crea el motor OCR local cumpliendo OcrEnginePort.
 * @param {{
 *   nombre?: string,
 *   tablaPinta?: Partial<Record<number, 'oro' | 'copa' | 'espada' | 'basto'>>,
 *   usarPinta?: boolean,
 *   cuadrosConfirmacion?: number,
 *   ventanaMultiFrame?: number
 * }} [opciones]
 */
export function crearMotorOcrLocal(opciones = {}) {
  const nombre = sanitizarTextoSeguro(opciones?.nombre ?? 'local-canvas-2d', 64) || 'local-canvas-2d';
  const tablaPinta = normalizarTablaPinta(opciones?.tablaPinta);
  const usarPinta = opciones?.usarPinta !== false;
  const cuadrosConfirmacion =
    Number.isInteger(opciones?.cuadrosConfirmacion) && opciones.cuadrosConfirmacion >= 1
      ? opciones.cuadrosConfirmacion
      : 1;
  const ventanaMultiFrame =
    Number.isInteger(opciones?.ventanaMultiFrame) && opciones.ventanaMultiFrame >= cuadrosConfirmacion
      ? opciones.ventanaMultiFrame
      : Math.max(3, cuadrosConfirmacion);

  /** @type {Array<Set<string>>} */
  const historialCuadros = [];

  function reiniciarEstabilizador() {
    historialCuadros.length = 0;
  }

  /**
   * Aplica estabilización multi-frame cuando cuadrosConfirmacion > 1:
   * una carta solo puede mantener confianza > 0.85 si fue observada de forma consistente
   * en al menos `cuadrosConfirmacion` cuadros dentro de la ventana deslizante.
   * @param {readonly LecturaCrudaCarta[]} lecturas
   * @param {number} minCuadros
   */
  function aplicarConfirmacionMultiFrame(lecturas, minCuadros) {
    if (minCuadros <= 1) {
      return lecturas;
    }

    const idsActuales = new Set(lecturas.map((l) => `${l.numero}-${l.palo}`));
    historialCuadros.push(idsActuales);
    if (historialCuadros.length > ventanaMultiFrame) {
      historialCuadros.shift();
    }

    return lecturas.map((lectura) => {
      const id = `${lectura.numero}-${lectura.palo}`;
      let apariciones = 0;
      for (const frameIds of historialCuadros) {
        if (frameIds.has(id)) apariciones += 1;
      }

      if (apariciones >= minCuadros) {
        return lectura;
      }

      const confCap =
        typeof lectura.confianza === 'number'
          ? Number(Math.min(TECHO_REVISION, lectura.confianza).toFixed(2))
          : 0.5;

      return Object.freeze({
        ...lectura,
        confianza: confCap,
      });
    });
  }

  /**
   * Analiza un cuadro RGBA localmente en memoria y devuelve lecturas crudas conservadoras.
   * @param {unknown} cuadro
   * @param {{ maxCandidatos?: number, cuadrosConfirmacion?: number }} [opcionesReconocimiento]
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

    const minCuadros =
      Number.isInteger(opcionesReconocimiento?.cuadrosConfirmacion) &&
      opcionesReconocimiento.cuadrosConfirmacion >= 1
        ? opcionesReconocimiento.cuadrosConfirmacion
        : cuadrosConfirmacion;

    const totalPixeles = cuadro.width * cuadro.height;
    const { grises, saturacion, media, desvio } = calcularLuminanciaYEstadisticas(
      cuadro.data,
      totalPixeles
    );

    if (media < 25 || desvio < 8) {
      return Object.freeze({
        lecturas: Object.freeze([]),
        advertencia: sanitizarTextoSeguro(
          'Poca luz o contraste insuficiente. Mejorá la iluminación o elegí tus cartas manualmente.',
          160
        ),
      });
    }

    const regiones = detectarRegionesCartas(
      grises,
      saturacion,
      cuadro.width,
      cuadro.height,
      media,
      desvio
    );

    if (regiones.length === 0) {
      return Object.freeze({
        lecturas: Object.freeze([]),
        advertencia: sanitizarTextoSeguro(
          'No se detectaron cartas claras en el encuadre. Reencuadrá o elegí manualmente.',
          160
        ),
      });
    }

    const lecturasBase = regiones
      .slice(0, maxCandidatos)
      .map((region) =>
        analizarRegionCarta(grises, cuadro.width, cuadro.height, region, {
          usarPinta,
          tablaPinta,
        })
      );

    const lecturasFinales = aplicarConfirmacionMultiFrame(lecturasBase, minCuadros);

    return Object.freeze({
      lecturas: Object.freeze(lecturasFinales),
      advertencia: null,
    });
  }

  return Object.freeze({
    nombre,
    esLocal: /** @type {const} */ (true),
    disponible: () => true,
    reconocerCuadro,
    reiniciarEstabilizador,
    obtenerTablaPinta: () => tablaPinta,
  });
}
