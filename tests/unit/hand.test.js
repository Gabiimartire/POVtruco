import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validarMano,
  crearMano,
  evaluarMano,
} from '../../src/domain/hand.js';

describe('hand.js — Contrato agnóstico Carta[], validación y evaluación integral de mano', () => {
  it('validarMano y crearMano aceptan exactamente 3 cartas distintas preservando su orden', () => {
    const entrada = [
      { numero: 4, palo: 'basto' },
      { numero: 1, palo: 'espada' },
      { numero: 7, palo: 'basto' },
    ];

    const validacion = validarMano(entrada);
    assert.equal(validacion.valida, true);
    assert.equal(validacion.mano.length, 3);
    assert.deepEqual(
      validacion.mano.map((c) => c.id),
      ['4-basto', '1-espada', '7-basto']
    );
    assert.equal(Object.isFrozen(validacion.mano), true);

    const mano = crearMano(entrada);
    assert.deepEqual(mano, validacion.mano);
    assert.equal(Object.isFrozen(mano), true);
  });

  it('validarMano y crearMano rechazan 0, 1, 2 o 4 cartas, no-arrays, duplicados y cartas inválidas', () => {
    const invalidas = [
      null,
      undefined,
      'mano',
      [],
      [{ numero: 1, palo: 'espada' }],
      [
        { numero: 1, palo: 'espada' },
        { numero: 7, palo: 'oro' },
      ],
      [
        { numero: 1, palo: 'espada' },
        { numero: 7, palo: 'oro' },
        { numero: 4, palo: 'copa' },
        { numero: 3, palo: 'basto' },
      ],
      // Duplicados
      [
        { numero: 1, palo: 'espada' },
        { numero: 1, palo: 'espada' },
        { numero: 4, palo: 'oro' },
      ],
      // Números prohibidos 8 y 9
      [
        { numero: 8, palo: 'oro' },
        { numero: 5, palo: 'copa' },
        { numero: 3, palo: 'basto' },
      ],
      [
        { numero: 9, palo: 'espada' },
        { numero: 5, palo: 'copa' },
        { numero: 3, palo: 'basto' },
      ],
      // Tipos string en numero
      [
        { numero: '4', palo: 'oro' },
        { numero: 5, palo: 'copa' },
        { numero: 3, palo: 'basto' },
      ],
    ];

    for (const caso of invalidas) {
      const res = validarMano(caso);
      assert.equal(res.valida, false);
      assert.equal(typeof res.error, 'string');
      assert.ok(res.error.length > 0);
      assert.throws(() => crearMano(caso));
    }
  });

  it('evaluarMano devuelve { mano, jerarquia, envido, comparaciones } congelado sin mutar la entrada', () => {
    const c1 = { numero: 4, palo: 'oro' };
    const c2 = { numero: 1, palo: 'espada' };
    const c3 = { numero: 7, palo: 'oro' };
    const entrada = [c1, c2, c3];
    const copiaEsperada = entrada.map((c) => ({ ...c }));

    const evaluacion = evaluarMano(entrada);

    // Estructura congelada
    assert.equal(Object.isFrozen(evaluacion), true);
    assert.equal(Object.isFrozen(evaluacion.mano), true);
    assert.equal(Object.isFrozen(evaluacion.jerarquia), true);
    assert.equal(Object.isFrozen(evaluacion.envido), true);
    assert.equal(Object.isFrozen(evaluacion.comparaciones), true);

    // Mano preservada en orden original
    assert.deepEqual(
      evaluacion.mano.map((c) => c.id),
      ['4-oro', '1-espada', '7-oro']
    );

    // Jerarquía por carta
    assert.equal(evaluacion.jerarquia.length, 3);
    assert.equal(evaluacion.jerarquia[0].peso, 0);
    assert.equal(evaluacion.jerarquia[0].nivel, 0);
    assert.equal(evaluacion.jerarquia[1].peso, 13);
    assert.equal(evaluacion.jerarquia[1].nivel, 13);
    assert.equal(evaluacion.jerarquia[2].peso, 10);
    assert.equal(evaluacion.jerarquia[2].nivel, 10);

    // Envido exacto sin Flor
    assert.equal(evaluacion.envido.puntos, 31);
    assert.equal(evaluacion.envido.tieneEnvidoDePalo, true);
    assert.equal('flor' in evaluacion.envido, false);

    // Comparaciones "a qué mata" contra las otras 39 cartas (sin excluir otras cartas propias)
    assert.equal(evaluacion.comparaciones.length, 3);
    assert.equal(evaluacion.comparaciones[0].mata.length, 0);
    assert.equal(evaluacion.comparaciones[0].empata.length, 3);
    assert.equal(evaluacion.comparaciones[0].pierde.length, 36);
    assert.equal(evaluacion.comparaciones[1].mata.length, 39);
    assert.equal(evaluacion.comparaciones[1].empata.length, 0);
    assert.equal(evaluacion.comparaciones[1].pierde.length, 0);

    // Sin mutación de entrada
    assert.equal(entrada[0], c1);
    assert.equal(entrada[1], c2);
    assert.equal(entrada[2], c3);
    assert.deepEqual(entrada, copiaEsperada);
  });
});
