import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PALOS,
  NUMEROS_VALIDOS,
  MAZO_40,
  crearMazo,
  esPaloValido,
  esNumeroValido,
  obtenerCarta,
  normalizarCarta,
} from '../../src/domain/deck.js';

describe('deck.js — SSOT de la baraja española de 40 cartas', () => {
  it('define exactamente 4 palos y 10 números válidos', () => {
    assert.deepEqual(PALOS, ['oro', 'copa', 'espada', 'basto']);
    assert.deepEqual(NUMEROS_VALIDOS, [1, 2, 3, 4, 5, 6, 7, 10, 11, 12]);
  });

  it('MAZO_40 contiene exactamente 40 cartas únicas (4 palos × 10 números) sin 8, 9 ni comodines', () => {
    assert.equal(MAZO_40.length, 40);

    const ids = new Set(MAZO_40.map((c) => c.id));
    assert.equal(ids.size, 40);

    for (const palo of PALOS) {
      const cartasDePalo = MAZO_40.filter((c) => c.palo === palo);
      assert.equal(cartasDePalo.length, 10);
      assert.deepEqual(
        cartasDePalo.map((c) => c.numero),
        [1, 2, 3, 4, 5, 6, 7, 10, 11, 12]
      );
    }

    assert.equal(
      MAZO_40.some((c) => c.numero === 8 || c.numero === 9),
      false
    );
  });

  it('todas las cartas tienen tipos numéricos estrictos para numero, peso y envido', () => {
    for (const carta of MAZO_40) {
      assert.equal(typeof carta.id, 'string');
      assert.equal(carta.id, `${carta.numero}-${carta.palo}`);
      assert.equal(typeof carta.numero, 'number');
      assert.equal(Number.isInteger(carta.numero), true);
      assert.equal(typeof carta.peso, 'number');
      assert.equal(Number.isInteger(carta.peso), true);
      assert.ok(carta.peso >= 0 && carta.peso <= 13);
      assert.equal(typeof carta.envido, 'number');
      assert.equal(Number.isInteger(carta.envido), true);
      assert.ok(carta.envido >= 0 && carta.envido <= 7);
    }
  });

  it('PALOS, NUMEROS_VALIDOS, MAZO_40 y cada Carta son estrictamente inmutables (Object.isFrozen)', () => {
    assert.equal(Object.isFrozen(PALOS), true);
    assert.equal(Object.isFrozen(NUMEROS_VALIDOS), true);
    assert.equal(Object.isFrozen(MAZO_40), true);

    for (const carta of MAZO_40) {
      assert.equal(Object.isFrozen(carta), true);
    }

    const copiaMazo = crearMazo();
    assert.equal(copiaMazo.length, 40);
    assert.notEqual(copiaMazo, MAZO_40);
    assert.equal(Object.isFrozen(copiaMazo), true);
    assert.deepEqual(copiaMazo, MAZO_40);
  });

  it('esPaloValido acepta únicamente los 4 palos oficiales', () => {
    for (const palo of ['oro', 'copa', 'espada', 'basto']) {
      assert.equal(esPaloValido(palo), true);
    }

    for (const invalido of ['ORO', 'diamante', 'corazon', 'comodin', '', null, undefined, 1, {}]) {
      assert.equal(esPaloValido(invalido), false);
    }
  });

  it('esNumeroValido rechaza 8, 9, 0, negativos, decimales, comodines y strings numéricos', () => {
    for (const numero of [1, 2, 3, 4, 5, 6, 7, 10, 11, 12]) {
      assert.equal(esNumeroValido(numero), true);
    }

    for (const invalido of [
      8,
      9,
      0,
      -1,
      -4,
      13,
      1.5,
      4.01,
      NaN,
      Infinity,
      '1',
      '4',
      '10',
      'comodin',
      null,
      undefined,
      true,
    ]) {
      assert.equal(esNumeroValido(invalido), false);
    }
  });

  it('obtenerCarta devuelve la instancia canónica congelada y rechaza entradas inválidas', () => {
    const anchoEspada = obtenerCarta(1, 'espada');
    assert.equal(anchoEspada.id, '1-espada');
    assert.equal(anchoEspada.peso, 13);
    assert.equal(anchoEspada.envido, 1);
    assert.equal(Object.isFrozen(anchoEspada), true);
    assert.equal(anchoEspada, obtenerCarta(1, 'espada'));

    const cuatroOro = obtenerCarta(4, 'oro');
    assert.equal(cuatroOro.peso, 0);
    assert.equal(cuatroOro.envido, 4);

    assert.throws(() => obtenerCarta(8, 'oro'), RangeError);
    assert.throws(() => obtenerCarta(9, 'copa'), RangeError);
    assert.throws(() => obtenerCarta(0, 'espada'), RangeError);
    assert.throws(() => obtenerCarta(-2, 'basto'), RangeError);
    assert.throws(() => obtenerCarta(4.5, 'oro'), TypeError);
    assert.throws(() => obtenerCarta('4', 'oro'), TypeError);
    assert.throws(() => obtenerCarta('1', 'espada'), TypeError);
    assert.throws(() => obtenerCarta(1, 'diamante'), RangeError);
    assert.throws(() => obtenerCarta(1, null), TypeError);
  });

  it('normalizarCarta ignora peso/envido/id externos falsos y devuelve la carta canónica SSOT', () => {
    const manipulada = {
      numero: 4,
      palo: 'oro',
      peso: 99,
      envido: 99,
      id: '1-espada',
    };

    const normalizada = normalizarCarta(manipulada);
    assert.equal(normalizada, obtenerCarta(4, 'oro'));
    assert.equal(normalizada.id, '4-oro');
    assert.equal(normalizada.peso, 0);
    assert.equal(normalizada.envido, 4);

    assert.throws(() => normalizarCarta(null), TypeError);
    assert.throws(() => normalizarCarta(undefined), TypeError);
    assert.throws(() => normalizarCarta('1-espada'), TypeError);
    assert.throws(() => normalizarCarta({ numero: '4', palo: 'oro' }), TypeError);
    assert.throws(() => normalizarCarta({ numero: 8, palo: 'oro' }), RangeError);
    assert.throws(() => normalizarCarta({ numero: 9, palo: 'basto' }), RangeError);
    assert.throws(() => normalizarCarta({ numero: 1, palo: 'comodin' }), RangeError);
  });
});
