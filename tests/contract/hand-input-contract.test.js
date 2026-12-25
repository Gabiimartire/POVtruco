import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { evaluarMano, validarMano } from '../../src/domain/hand.js';

/**
 * Productor simulado 1: selector manual clásico (UI).
 * Devuelve el contrato agnóstico CartaInput[] (3 objetos { numero, palo }).
 */
function producirDesdeSelectorManual(selecciones) {
  return selecciones.map(({ numero, palo }) => ({ numero, palo }));
}

/**
 * Productor simulado 2: futuro adaptador de escáner/OCR con fallback manual.
 * Incluye metadatos propios del escáner que el dominio ignora/normaliza,
 * o completa cartas faltantes mediante corrección manual.
 */
function producirDesdeAdaptadorEscaner(detecciones, fallbackManual = []) {
  const combinadas = [...detecciones, ...fallbackManual].slice(0, 3);
  return combinadas.map((item) => ({
    numero: item.numero,
    palo: item.palo,
    confianza: item.confianza ?? 1,
    origen: item.origen ?? 'scanner',
  }));
}

describe('Contrato agnóstico Carta[] — Selector manual vs adaptador de escáner simulado', () => {
  it('evaluarMano produce resultados profundamente idénticos y deterministas independientemente del origen', () => {
    const manoManual = producirDesdeSelectorManual([
      { numero: 7, palo: 'oro' },
      { numero: 5, palo: 'oro' },
      { numero: 1, palo: 'espada' },
    ]);

    const manoEscaner = producirDesdeAdaptadorEscaner([
      { numero: 7, palo: 'oro', confianza: 0.98, origen: 'scanner' },
      { numero: 5, palo: 'oro', confianza: 0.95, origen: 'scanner' },
      { numero: 1, palo: 'espada', confianza: 0.99, origen: 'scanner' },
    ]);

    const manoEscanerConFallback = producirDesdeAdaptadorEscaner(
      [
        { numero: 7, palo: 'oro', confianza: 0.97, origen: 'scanner' },
        { numero: 5, palo: 'oro', confianza: 0.92, origen: 'scanner' },
      ],
      [{ numero: 1, palo: 'espada', confianza: 1, origen: 'manual-fallback' }]
    );

    const evalManual = evaluarMano(manoManual);
    const evalEscaner = evaluarMano(manoEscaner);
    const evalFallback = evaluarMano(manoEscanerConFallback);

    assert.deepStrictEqual(evalEscaner, evalManual);
    assert.deepStrictEqual(evalFallback, evalManual);
    assert.strictEqual(evalManual.envido.puntos, 32);
    assert.strictEqual(evalManual.jerarquia[2].peso, 13);
  });

  it('rechaza lecturas duplicadas o cartas inválidas (8, 9, tipos no numéricos) desde cualquier productor', () => {
    const lecturasInvalidas = [
      // Duplicadas por OCR
      producirDesdeAdaptadorEscaner([
        { numero: 1, palo: 'espada' },
        { numero: 1, palo: 'espada' },
        { numero: 4, palo: 'oro' },
      ]),
      // Carta 8 inexistente
      producirDesdeAdaptadorEscaner([
        { numero: 8, palo: 'oro' },
        { numero: 1, palo: 'espada' },
        { numero: 4, palo: 'basto' },
      ]),
      // Carta 9 inexistente
      producirDesdeSelectorManual([
        { numero: 9, palo: 'copa' },
        { numero: 2, palo: 'oro' },
        { numero: 3, palo: 'basto' },
      ]),
      // Número como string
      producirDesdeSelectorManual([
        { numero: '7', palo: 'espada' },
        { numero: 1, palo: 'basto' },
        { numero: 4, palo: 'copa' },
      ]),
      // Detección incompleta sin fallback
      producirDesdeAdaptadorEscaner([
        { numero: 1, palo: 'espada' },
        { numero: 7, palo: 'oro' },
      ]),
    ];

    for (const manoInvalida of lecturasInvalidas) {
      const validacion = validarMano(manoInvalida);
      assert.strictEqual(validacion.valida, false);
      assert.throws(() => evaluarMano(manoInvalida));
    }
  });

  it('preserva no mutación estricta de las colecciones y objetos de entrada', () => {
    const entrada = producirDesdeAdaptadorEscaner([
      { numero: 12, palo: 'copa', confianza: 0.91, origen: 'scanner' },
      { numero: 6, palo: 'copa', confianza: 0.96, origen: 'scanner' },
      { numero: 4, palo: 'copa', confianza: 0.94, origen: 'scanner' },
    ]);
    const instantanea = structuredClone(entrada);

    const evaluacion = evaluarMano(entrada);

    assert.deepStrictEqual(entrada, instantanea);
    assert.strictEqual(evaluacion.envido.puntos, 30);
    assert.strictEqual(Object.isFrozen(evaluacion), true);
  });
});
