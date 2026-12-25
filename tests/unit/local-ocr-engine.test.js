import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  crearMotorOcrLocal,
  combinarPaloYPinta,
  TABLA_PINTA_DEFECTO,
} from '../../src/adapters/local-ocr-engine.js';
import { normalizarLecturasEscaner } from '../../src/adapters/scanner-normalizer.js';
import { crearAdaptadorEscaner } from '../../src/adapters/scanner-hand-adapter.js';

/**
 * Crea un cuadro RGBA sintético con fondo oscuro y N rectángulos blancos (simulando cartas).
 * @param {number} width
 * @param {number} height
 * @param {number} cantidadCartas
 */
function crearCuadroSinteticoConCartas(width, height, cantidadCartas) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const idx = i * 4;
    data[idx] = 15;
    data[idx + 1] = 20;
    data[idx + 2] = 18;
    data[idx + 3] = 255;
  }

  if (cantidadCartas > 0) {
    const anchoSlot = Math.floor(width / cantidadCartas);
    const margenX = Math.max(2, Math.floor(anchoSlot * 0.2));
    const margenY = Math.max(2, Math.floor(height * 0.15));

    for (let c = 0; c < cantidadCartas; c += 1) {
      const x0 = c * anchoSlot + margenX;
      const x1 = (c + 1) * anchoSlot - margenX;
      const y0 = margenY;
      const y1 = height - margenY;

      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const idx = (y * width + x) * 4;
          const esTinta = x < x0 + 4 && y < y0 + 4;
          data[idx] = esTinta ? 180 : 240;
          data[idx + 1] = esTinta ? 40 : 240;
          data[idx + 2] = esTinta ? 30 : 240;
          data[idx + 3] = 255;
        }
      }
    }
  }

  return { width, height, data };
}

/**
 * Renderiza una carta sintética nítida (escala de grises, sin colores fijos) con marco interno,
 * cortes opcionales de pinta (0..3), dígito '1' o '7' en ambas esquinas y motivo geométrico de espada.
 * @param {{
 *   width?: number,
 *   height?: number,
 *   cortesPinta?: number | null,
 *   bajoContraste?: boolean,
 *   horizontal?: boolean,
 *   digito?: 1 | 7
 * }} [opts]
 */
function crearCartaSinteticaDetallada(opts = {}) {
  const baseW = 200;
  const baseH = 280;
  const cortesPinta = opts.cortesPinta === undefined ? 2 : opts.cortesPinta;
  const bajoContraste = opts.bajoContraste === true;
  const digito = opts.digito ?? 1;

  const fondo = bajoContraste ? 70 : 25;
  const papel = bajoContraste ? 185 : 238;
  const tinta = bajoContraste ? 95 : 22;

  const buf = new Uint8ClampedArray(baseW * baseH * 4);
  for (let i = 0; i < baseW * baseH; i += 1) {
    buf[i * 4] = fondo;
    buf[i * 4 + 1] = fondo;
    buf[i * 4 + 2] = fondo;
    buf[i * 4 + 3] = 255;
  }

  const pintar = (x, y, val) => {
    if (x < 0 || x >= baseW || y < 0 || y >= baseH) return;
    const idx = (y * baseW + x) * 4;
    buf[idx] = val;
    buf[idx + 1] = val;
    buf[idx + 2] = val;
    buf[idx + 3] = 255;
  };

  const cx0 = 24;
  const cx1 = 176;
  const cy0 = 24;
  const cy1 = 256;

  // Papel de carta
  for (let y = cy0; y <= cy1; y += 1) {
    for (let x = cx0; x <= cx1; x += 1) {
      pintar(x, y, papel);
    }
  }

  // Marco interno (si cortesPinta !== null)
  const mx0 = cx0 + 14;
  const mx1 = cx1 - 14;
  const my0 = cy0 + 16;
  const my1 = cy1 - 16;

  if (cortesPinta !== null) {
    // Laterales verticales
    for (let y = my0; y <= my1; y += 1) {
      for (let t = 0; t < 2; t += 1) {
        pintar(mx0 + t, y, tinta);
        pintar(mx1 - t, y, tinta);
      }
    }
    // Horizontales superior e inferior con `cortesPinta` cortes limpios
    const anchoMarco = mx1 - mx0 + 1;
    const segmentos = cortesPinta + 1;
    const hueco = 14;
    const largoSeg = Math.floor((anchoMarco - cortesPinta * hueco) / segmentos);
    for (let s = 0; s < segmentos; s += 1) {
      const sx0 = mx0 + s * (largoSeg + hueco);
      const sx1 = Math.min(mx1, sx0 + largoSeg - 1);
      for (let x = sx0; x <= sx1; x += 1) {
        for (let t = 0; t < 2; t += 1) {
          pintar(x, my0 + t, tinta);
          pintar(x, my1 - t, tinta);
        }
      }
    }
  }

  // Dibujar dígito en esquina superior izquierda y rotado 180° en esquina inferior derecha
  const dibujarDigito = (ox, oy, rot180) => {
    const put = (dx, dy) => {
      const px = rot180 ? ox + (14 - dx) : ox + dx;
      const py = rot180 ? oy + (22 - dy) : oy + dy;
      for (let ty = 0; ty < 2; ty += 1) {
        for (let tx = 0; tx < 2; tx += 1) {
          pintar(px + tx, py + ty, tinta);
        }
      }
    };
    if (digito === 1) {
      for (let y = 1; y <= 20; y += 1) put(8, y);
      for (let k = 0; k <= 4; k += 1) put(8 - k, 1 + k);
    } else {
      // Dígito 7
      for (let x = 2; x <= 12; x += 1) put(x, 2);
      for (let y = 2; y <= 20; y += 1) {
        const x = Math.round(12 - ((y - 2) / 18) * 7);
        put(x, y);
      }
    }
  };

  dibujarDigito(mx0 + 6, my0 + 6, false);
  dibujarDigito(mx1 - 21, my1 - 29, true);

  // Motivo geométrico de espada (trazos verticales largos, sin color)
  for (const bx of [82, 100, 118]) {
    for (let y = my0 + 42; y <= my1 - 42; y += 1) {
      pintar(bx, y, tinta);
      pintar(bx + 1, y, tinta);
      pintar(bx + 5, y, tinta);
      pintar(bx + 6, y, tinta);
    }
  }

  if (!opts.horizontal) {
    return { width: baseW, height: baseH, data: buf };
  }

  // Rotar 90° a horizontal (landscape) para verificar corrección de orientación
  const rotW = baseH;
  const rotH = baseW;
  const rot = new Uint8ClampedArray(rotW * rotH * 4);
  for (let y = 0; y < baseH; y += 1) {
    for (let x = 0; x < baseW; x += 1) {
      const src = (y * baseW + x) * 4;
      const rx = baseH - 1 - y;
      const ry = x;
      const dst = (ry * rotW + rx) * 4;
      rot[dst] = buf[src];
      rot[dst + 1] = buf[src + 1];
      rot[dst + 2] = buf[src + 2];
      rot[dst + 3] = buf[src + 3];
    }
  }
  return { width: rotW, height: rotH, data: rot };
}

describe('local-ocr-engine.js — Puerto OcrEnginePort 100% local en Canvas 2D', () => {
  it('expone contrato OcrEnginePort con esLocal === true, disponible() === true y tablaPinta editable', () => {
    const motor = crearMotorOcrLocal();
    assert.equal(typeof motor.nombre, 'string');
    assert.equal(motor.esLocal, true);
    assert.equal(motor.disponible(), true);
    assert.equal(Object.isFrozen(motor), true);
    assert.deepEqual(motor.obtenerTablaPinta(), TABLA_PINTA_DEFECTO);

    const motorCustom = crearMotorOcrLocal({
      tablaPinta: { 0: 'basto', 3: 'oro' },
    });
    assert.equal(motorCustom.obtenerTablaPinta()[0], 'basto');
    assert.equal(motorCustom.obtenerTablaPinta()[3], 'oro');
    assert.equal(motorCustom.obtenerTablaPinta()[1], 'copa');
  });

  it('degrada de forma segura sin lanzar excepciones ante cuadros null o dimensiones inválidas', async () => {
    const motor = crearMotorOcrLocal();

    const entradasInvalidas = [
      null,
      undefined,
      {},
      { width: 0, height: 10, data: new Uint8ClampedArray(0) },
      { width: 4, height: 4, data: new Uint8ClampedArray(10) },
      { width: -2, height: 4, data: new Uint8ClampedArray(32) },
    ];

    for (const invalida of entradasInvalidas) {
      const res = await motor.reconocerCuadro(invalida);
      assert.deepEqual(res.lecturas, []);
      assert.equal(typeof res.advertencia, 'string');
      assert.ok(res.advertencia.length > 0);
      assert.equal(Object.isFrozen(res), true);
    }
  });

  it('informa poca luz/contraste ante cuadro oscuro y detecta regiones locales sin llamadas de red', async () => {
    const motor = crearMotorOcrLocal();

    const oscuro = crearCuadroSinteticoConCartas(60, 40, 0);
    const resOscuro = await motor.reconocerCuadro(oscuro);
    assert.equal(resOscuro.lecturas.length, 0);
    assert.ok(resOscuro.advertencia);

    const conTresCartas = crearCuadroSinteticoConCartas(90, 40, 3);
    const copiaAntes = new Uint8ClampedArray(conTresCartas.data);

    const res = await motor.reconocerCuadro(conTresCartas);
    assert.equal(res.lecturas.length, 3);
    assert.equal(res.advertencia, null);
    assert.deepEqual(conTresCartas.data, copiaAntes);

    // Confianza conservadora <= 0.85 para exigir confirmación explícita
    for (const lectura of res.lecturas) {
      assert.equal(typeof lectura.numero, 'number');
      assert.equal(typeof lectura.palo, 'string');
      assert.ok(lectura.confianza <= 0.85);
      assert.ok(Array.isArray(lectura.alternativas));
    }
  });

  it('combinarPaloYPinta refuerza ante coincidencia, baja a revisión ante contradicción y no penaliza si falta pinta', () => {
    const visualEspada = {
      palo: /** @type {const} */ ('espada'),
      confianza: 0.82,
      margen: 0.14,
      alternativas: [{ palo: /** @type {const} */ ('basto'), confianza: 0.68 }],
    };

    // 1. Pinta presente con alta confianza y coincidente -> sube confianza
    const coincide = combinarPaloYPinta(visualEspada, {
      presente: true,
      cortes: 2,
      palo: 'espada',
      confianza: 0.92,
    });
    assert.equal(coincide.palo, 'espada');
    assert.equal(coincide.reforzadoPorPinta, true);
    assert.equal(coincide.contradiccionPinta, false);
    assert.ok(coincide.confianza > visualEspada.confianza);
    assert.ok(coincide.confianza > 0.85);

    // 2. Pinta contradice al clasificador visual -> baja obligatoriamente a revisión explícita
    const contradice = combinarPaloYPinta(visualEspada, {
      presente: true,
      cortes: 0,
      palo: 'oro',
      confianza: 0.92,
    });
    assert.equal(contradice.contradiccionPinta, true);
    assert.equal(contradice.reforzadoPorPinta, false);
    assert.ok(contradice.confianza <= 0.7, 'Ante contradicción nunca debe superar umbral de aceptación');
    assert.ok(
      contradice.alternativas.some((a) => a.palo === 'oro' || a.palo === 'espada'),
      'Debe exponer el palo en conflicto como alternativa para revisión explícita'
    );

    // 3. Pinta ausente -> no penaliza ni bloquea
    const sinPinta = combinarPaloYPinta(visualEspada, {
      presente: false,
      cortes: null,
      palo: null,
      confianza: 0,
    });
    assert.equal(sinPinta.palo, visualEspada.palo);
    assert.equal(sinPinta.confianza, visualEspada.confianza);
    assert.equal(sinPinta.margen, visualEspada.margen);
    assert.equal(sinPinta.contradiccionPinta, false);
  });

  it('reconoce carta en escala de grises (sin colores fijos) con orientación horizontal, bajo contraste y pinta', async () => {
    const motor = crearMotorOcrLocal();

    // Carta 1 de espada con pinta coincidente (2 cortes) en bajo contraste y sin color
    const cartaGris = crearCartaSinteticaDetallada({
      digito: 1,
      cortesPinta: 2,
      bajoContraste: true,
      horizontal: false,
    });
    const resGris = await motor.reconocerCuadro(cartaGris);
    assert.equal(resGris.lecturas.length, 1);
    assert.equal(resGris.lecturas[0].numero, 1);
    assert.equal(resGris.lecturas[0].palo, 'espada');
    assert.ok(resGris.lecturas[0].confianza > 0.85);
    assert.deepEqual(resGris.lecturas[0].alternativas, []);

    // Misma carta rotada 90° (landscape) -> corrección de orientación básica
    const cartaHorizontal = crearCartaSinteticaDetallada({
      digito: 1,
      cortesPinta: 2,
      horizontal: true,
    });
    const resHoriz = await motor.reconocerCuadro(cartaHorizontal);
    assert.equal(resHoriz.lecturas.length, 1);
    assert.equal(resHoriz.lecturas[0].numero, 1);
    assert.equal(resHoriz.lecturas[0].palo, 'espada');

    // Contradicción pinta (0 cortes = oro) vs motivo visual (espada) -> baja a revisión explícita
    const cartaConflicto = crearCartaSinteticaDetallada({
      digito: 1,
      cortesPinta: 0,
    });
    const resConflicto = await motor.reconocerCuadro(cartaConflicto);
    assert.equal(resConflicto.lecturas.length, 1);
    assert.ok(resConflicto.lecturas[0].confianza <= 0.85);
    const normConflicto = normalizarLecturasEscaner(resConflicto);
    assert.equal(normConflicto.requiereConfirmacionExplicita, true);
    assert.equal(normConflicto.vistaPreviaLista, false);

    // Sin pinta (sin marco) -> no bloquea la lectura visual ni lanza error
    const cartaSinPinta = crearCartaSinteticaDetallada({
      digito: 1,
      cortesPinta: null,
    });
    const resSinPinta = await motor.reconocerCuadro(cartaSinPinta);
    assert.equal(resSinPinta.lecturas.length, 1);
    assert.equal(resSinPinta.lecturas[0].palo, 'espada');
  });

  it('mantiene confirmación multi-frame y se integra con scanner-hand-adapter.js y scanner-normalizer.js', async () => {
    const motorMulti = crearMotorOcrLocal({ cuadrosConfirmacion: 2, ventanaMultiFrame: 3 });
    const cartaClara = crearCartaSinteticaDetallada({ digito: 1, cortesPinta: 2 });

    // Frame 1: aún no alcanza 2 cuadros consistentes -> confianza acotada <= 0.85 (abstención)
    const f1 = await motorMulti.reconocerCuadro(cartaClara);
    assert.equal(f1.lecturas.length, 1);
    assert.ok(f1.lecturas[0].confianza <= 0.85);

    // Frame 2 consistente: supera umbral de estabilización
    const f2 = await motorMulti.reconocerCuadro(cartaClara);
    assert.equal(f2.lecturas.length, 1);
    assert.equal(f2.lecturas[0].numero, 1);
    assert.equal(f2.lecturas[0].palo, 'espada');
    assert.ok(f2.lecturas[0].confianza > 0.85);

    // Al reiniciar estabilizador vuelve a exigir confirmación multi-frame
    motorMulti.reiniciarEstabilizador();
    const f3 = await motorMulti.reconocerCuadro(cartaClara);
    assert.ok(f3.lecturas[0].confianza <= 0.85);

    // Integración directa con ScannerHandAdapter
    const adaptador = crearAdaptadorEscaner({
      camera: {
        estaDisponible: () => true,
        estaActiva: () => true,
        iniciar: async () => ({ ok: true }),
        detener() {},
        vincularVideo() {},
        capturarCuadro: () => cartaClara,
      },
      ocrEngine: motorMulti,
    });
    adaptador.iniciar(() => {});
    const estado = await adaptador.procesarCuadro(cartaClara);
    assert.equal(estado.candidatos.length, 1);
    assert.equal(estado.candidatos[0].carta.id, '1-espada');
    assert.equal(estado.esCapturaParcial, true);
    assert.equal(estado.requiereConfirmacionExplicita, true);
  });
});
