import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { crearMotorOcrLocal } from '../../src/adapters/local-ocr-engine.js';

/**
 * Crea un cuadro RGBA sintético con fondo oscuro y N rectángulos blancos (simulando cartas).
 * @param {number} width
 * @param {number} height
 * @param {number} cantidadCartas
 */
function crearCuadroSinteticoConCartas(width, height, cantidadCartas) {
  const data = new Uint8ClampedArray(width * height * 4);
  // Fondo oscuro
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
          // Carta blanca con marca de tinta en esquina superior izquierda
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

describe('local-ocr-engine.js — Puerto OcrEnginePort 100% local en Canvas 2D', () => {
  it('expone contrato OcrEnginePort con esLocal === true y disponible() === true', () => {
    const motor = crearMotorOcrLocal();
    assert.equal(typeof motor.nombre, 'string');
    assert.equal(motor.esLocal, true);
    assert.equal(motor.disponible(), true);
    assert.equal(Object.isFrozen(motor), true);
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
    // No muta el buffer original del cuadro
    assert.deepEqual(conTresCartas.data, copiaAntes);

    // Confianza conservadora <= 0.85 para exigir confirmación explícita
    for (const lectura of res.lecturas) {
      assert.equal(typeof lectura.numero, 'number');
      assert.equal(typeof lectura.palo, 'string');
      assert.ok(lectura.confianza <= 0.85);
      assert.ok(Array.isArray(lectura.alternativas));
    }
  });
});
