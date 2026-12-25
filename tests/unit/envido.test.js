import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  obtenerValorEnvidoCarta,
  calcularEnvido,
} from '../../src/domain/envido.js';

describe('envido.js — Cálculo puro e inmutable de envido (sin Flor)', () => {
  it('obtenerValorEnvidoCarta asigna 1..7 nominal y 0 a las figuras 10, 11, 12', () => {
    for (const numero of [1, 2, 3, 4, 5, 6, 7]) {
      const valor = obtenerValorEnvidoCarta({ numero, palo: 'oro' });
      assert.equal(typeof valor, 'number');
      assert.equal(valor, numero);
    }

    for (const figura of [10, 11, 12]) {
      const valor = obtenerValorEnvidoCarta({ numero: figura, palo: 'copa' });
      assert.equal(typeof valor, 'number');
      assert.equal(valor, 0);
    }
  });

  it('calcula envido con 2 cartas del mismo palo (ej. 7-oro, 5-oro, 1-espada → 32)', () => {
    const mano = [
      { numero: 7, palo: 'oro' },
      { numero: 5, palo: 'oro' },
      { numero: 1, palo: 'espada' },
    ];

    const res = calcularEnvido(mano);
    assert.equal(res.puntos, 32);
    assert.equal(res.tieneEnvidoDePalo, true);
    assert.equal(res.cartasUsadas.length, 2);
    assert.deepEqual(
      res.cartasUsadas.map((c) => c.id),
      ['7-oro', '5-oro']
    );
    assert.equal(Object.isFrozen(res), true);
    assert.equal(Object.isFrozen(res.cartasUsadas), true);
  });

  it('calcula envido con 2 figuras del mismo palo (20 puntos)', () => {
    const mano = [
      { numero: 10, palo: 'copa' },
      { numero: 12, palo: 'copa' },
      { numero: 7, palo: 'oro' },
    ];

    const res = calcularEnvido(mano);
    assert.equal(res.puntos, 20);
    assert.equal(res.tieneEnvidoDePalo, true);
    assert.equal(res.cartasUsadas.length, 2);
  });

  it('calcula envido con 3 cartas del mismo palo incluyendo figuras, tomando las 2 mayores + 20 y sin Flor', () => {
    const manoMixta = [
      { numero: 12, palo: 'copa' },
      { numero: 6, palo: 'copa' },
      { numero: 4, palo: 'copa' },
    ];

    const resMixta = calcularEnvido(manoMixta);
    assert.equal(resMixta.puntos, 30);
    assert.equal(resMixta.tieneEnvidoDePalo, true);
    assert.deepEqual(
      resMixta.cartasUsadas.map((c) => c.id),
      ['6-copa', '4-copa']
    );
    assert.equal('flor' in resMixta, false);
    assert.deepEqual(Object.keys(resMixta).sort(), [
      'cartasUsadas',
      'puntos',
      'tieneEnvidoDePalo',
    ]);

    const manoSoloFiguras = [
      { numero: 10, palo: 'oro' },
      { numero: 11, palo: 'oro' },
      { numero: 12, palo: 'oro' },
    ];

    const resFiguras = calcularEnvido(manoSoloFiguras);
    assert.equal(resFiguras.puntos, 20);
    assert.equal(resFiguras.tieneEnvidoDePalo, true);
    assert.equal(resFiguras.cartasUsadas.length, 2);
    assert.equal('flor' in resFiguras, false);

    const manoMaxima = [
      { numero: 5, palo: 'espada' },
      { numero: 7, palo: 'espada' },
      { numero: 6, palo: 'espada' },
    ];

    const resMaxima = calcularEnvido(manoMaxima);
    assert.equal(resMaxima.puntos, 33);
    assert.deepEqual(
      resMaxima.cartasUsadas.map((c) => c.id),
      ['7-espada', '6-espada']
    );
  });

  it('calcula envido con 3 palos distintos (mayor nominal 0..7 y 0 si todas son figuras)', () => {
    const manoDistintos = [
      { numero: 10, palo: 'oro' },
      { numero: 7, palo: 'basto' },
      { numero: 3, palo: 'espada' },
    ];

    const res = calcularEnvido(manoDistintos);
    assert.equal(res.puntos, 7);
    assert.equal(res.tieneEnvidoDePalo, false);
    assert.deepEqual(
      res.cartasUsadas.map((c) => c.id),
      ['7-basto']
    );

    const manoTresFiguras = [
      { numero: 10, palo: 'oro' },
      { numero: 11, palo: 'copa' },
      { numero: 12, palo: 'espada' },
    ];

    const resCero = calcularEnvido(manoTresFiguras);
    assert.equal(resCero.puntos, 0);
    assert.equal(resCero.tieneEnvidoDePalo, false);
    assert.equal(resCero.cartasUsadas.length, 1);
  });

  it('NO muta el orden ni las referencias/valores de la mano original', () => {
    const c1 = { numero: 12, palo: 'copa' };
    const c2 = { numero: 4, palo: 'copa' };
    const c3 = { numero: 7, palo: 'copa' };
    const manoOriginal = [c1, c2, c3];
    const snapshot = manoOriginal.map((c) => ({ ...c }));

    const res = calcularEnvido(manoOriginal);
    assert.equal(res.puntos, 31);

    // Orden y referencias exactas preservadas
    assert.equal(manoOriginal.length, 3);
    assert.equal(manoOriginal[0], c1);
    assert.equal(manoOriginal[1], c2);
    assert.equal(manoOriginal[2], c3);
    assert.deepEqual(manoOriginal, snapshot);
  });

  it('rechaza manos inválidas (cardinalidad incorrecta, duplicados o cartas inválidas)', () => {
    assert.throws(() => calcularEnvido([]));
    assert.throws(() => calcularEnvido([{ numero: 1, palo: 'espada' }]));
    assert.throws(() =>
      calcularEnvido([
        { numero: 1, palo: 'espada' },
        { numero: 1, palo: 'espada' },
        { numero: 4, palo: 'oro' },
      ])
    );
    assert.throws(() =>
      calcularEnvido([
        { numero: 8, palo: 'oro' },
        { numero: 5, palo: 'oro' },
        { numero: 1, palo: 'espada' },
      ])
    );
  });
});
