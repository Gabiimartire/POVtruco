import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MAZO_40, obtenerCarta } from '../../src/domain/deck.js';
import {
  obtenerPesoCarta,
  compararCartas,
  consultarAQueMata,
} from '../../src/domain/hierarchy.js';

describe('hierarchy.js — Jerarquía oficial de 14 niveles (0–13) y "a qué mata"', () => {
  it('asigna los 14 niveles oficiales (0–13) con tipo estricto number', () => {
    const casos = [
      { numero: 1, palo: 'espada', esperado: 13 },
      { numero: 1, palo: 'basto', esperado: 12 },
      { numero: 7, palo: 'espada', esperado: 11 },
      { numero: 7, palo: 'oro', esperado: 10 },
      { numero: 3, palo: 'oro', esperado: 9 },
      { numero: 3, palo: 'copa', esperado: 9 },
      { numero: 3, palo: 'espada', esperado: 9 },
      { numero: 3, palo: 'basto', esperado: 9 },
      { numero: 2, palo: 'oro', esperado: 8 },
      { numero: 2, palo: 'copa', esperado: 8 },
      { numero: 2, palo: 'espada', esperado: 8 },
      { numero: 2, palo: 'basto', esperado: 8 },
      { numero: 1, palo: 'oro', esperado: 7 },
      { numero: 1, palo: 'copa', esperado: 7 },
      { numero: 12, palo: 'oro', esperado: 6 },
      { numero: 12, palo: 'basto', esperado: 6 },
      { numero: 11, palo: 'copa', esperado: 5 },
      { numero: 11, palo: 'espada', esperado: 5 },
      { numero: 10, palo: 'oro', esperado: 4 },
      { numero: 10, palo: 'basto', esperado: 4 },
      { numero: 7, palo: 'copa', esperado: 3 },
      { numero: 7, palo: 'basto', esperado: 3 },
      { numero: 6, palo: 'oro', esperado: 2 },
      { numero: 6, palo: 'espada', esperado: 2 },
      { numero: 5, palo: 'copa', esperado: 1 },
      { numero: 5, palo: 'basto', esperado: 1 },
      { numero: 4, palo: 'oro', esperado: 0 },
      { numero: 4, palo: 'copa', esperado: 0 },
      { numero: 4, palo: 'espada', esperado: 0 },
      { numero: 4, palo: 'basto', esperado: 0 },
    ];

    for (const { numero, palo, esperado } of casos) {
      const peso = obtenerPesoCarta({ numero, palo });
      assert.equal(typeof peso, 'number');
      assert.equal(peso, esperado, `Peso incorrecto para ${numero}-${palo}`);
    }

    const pesosUnicos = new Set(MAZO_40.map((c) => obtenerPesoCarta(c)));
    assert.equal(pesosUnicos.size, 14);
    for (let nivel = 0; nivel <= 13; nivel += 1) {
      assert.equal(pesosUnicos.has(nivel), true);
    }
  });

  it('el 4 (peso 0) no mata a ninguna carta, empata con los otros tres 4 y pierde ante 36', () => {
    for (const palo of ['oro', 'copa', 'espada', 'basto']) {
      const cuatro = obtenerCarta(4, palo);
      assert.equal(obtenerPesoCarta(cuatro), 0);

      const resultado = consultarAQueMata(cuatro);
      assert.equal(resultado.carta, cuatro);
      assert.equal(resultado.mata.length, 0);
      assert.equal(resultado.empata.length, 3);
      assert.equal(resultado.pierde.length, 36);
      assert.equal(
        resultado.empata.every((c) => c.numero === 4 && c.id !== cuatro.id),
        true
      );
      assert.equal(Object.isFrozen(resultado), true);
      assert.equal(Object.isFrozen(resultado.mata), true);
      assert.equal(Object.isFrozen(resultado.empata), true);
      assert.equal(Object.isFrozen(resultado.pierde), true);
    }
  });

  it('el 1 de espada (peso 13) mata a las otras 39 cartas y no empata ni pierde con ninguna', () => {
    const anchoEspada = obtenerCarta(1, 'espada');
    assert.equal(obtenerPesoCarta(anchoEspada), 13);

    const resultado = consultarAQueMata(anchoEspada);
    assert.equal(resultado.carta, anchoEspada);
    assert.equal(resultado.mata.length, 39);
    assert.equal(resultado.empata.length, 0);
    assert.equal(resultado.pierde.length, 0);
    assert.equal(
      resultado.mata.some((c) => c.id === '1-espada'),
      false
    );
  });

  it('compararCartas y consultarAQueMata reportan "empata" en todos los niveles con múltiples cartas', () => {
    const paresDeEmpate = [
      [{ numero: 4, palo: 'oro' }, { numero: 4, palo: 'espada' }, 3],
      [{ numero: 5, palo: 'oro' }, { numero: 5, palo: 'copa' }, 3],
      [{ numero: 6, palo: 'espada' }, { numero: 6, palo: 'basto' }, 3],
      [{ numero: 7, palo: 'copa' }, { numero: 7, palo: 'basto' }, 1],
      [{ numero: 10, palo: 'oro' }, { numero: 10, palo: 'basto' }, 3],
      [{ numero: 11, palo: 'copa' }, { numero: 11, palo: 'espada' }, 3],
      [{ numero: 12, palo: 'oro' }, { numero: 12, palo: 'copa' }, 3],
      [{ numero: 1, palo: 'oro' }, { numero: 1, palo: 'copa' }, 1],
      [{ numero: 2, palo: 'espada' }, { numero: 2, palo: 'basto' }, 3],
      [{ numero: 3, palo: 'oro' }, { numero: 3, palo: 'espada' }, 3],
    ];

    for (const [cartaA, cartaB, empatesEsperados] of paresDeEmpate) {
      assert.equal(compararCartas(cartaA, cartaB), 'empata');
      assert.equal(compararCartas(cartaB, cartaA), 'empata');

      const res = consultarAQueMata(cartaA);
      assert.equal(res.empata.length, empatesEsperados);
      assert.equal(
        res.empata.some((c) => c.numero === cartaB.numero && c.palo === cartaB.palo),
        true
      );
    }

    assert.equal(compararCartas({ numero: 1, palo: 'espada' }, { numero: 4, palo: 'oro' }), 'mata');
    assert.equal(compararCartas({ numero: 4, palo: 'oro' }, { numero: 5, palo: 'oro' }), 'pierde');
    assert.equal(compararCartas({ numero: 7, palo: 'oro' }, { numero: 7, palo: 'copa' }), 'mata');
  });

  it('para las 40 cartas se cumple mata + empata + pierde === 39 con partición disjunta y sin incluirse', () => {
    for (const carta of MAZO_40) {
      const { mata, empata, pierde } = consultarAQueMata(carta);

      assert.equal(mata.length + empata.length + pierde.length, 39);

      const idsMata = new Set(mata.map((c) => c.id));
      const idsEmpata = new Set(empata.map((c) => c.id));
      const idsPierde = new Set(pierde.map((c) => c.id));

      assert.equal(idsMata.has(carta.id), false);
      assert.equal(idsEmpata.has(carta.id), false);
      assert.equal(idsPierde.has(carta.id), false);

      const todos = new Set([...idsMata, ...idsEmpata, ...idsPierde]);
      assert.equal(todos.size, 39);

      for (const c of mata) {
        assert.ok(c.peso < carta.peso);
      }
      for (const c of empata) {
        assert.equal(c.peso, carta.peso);
      }
      for (const c of pierde) {
        assert.ok(c.peso > carta.peso);
      }
    }
  });
});
