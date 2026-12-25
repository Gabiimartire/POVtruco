import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  CLAVE_MANO,
  CLAVE_ANOTADOR,
  crearAdaptadorPersistencia,
} from '../../src/adapters/session-storage-adapter.js';
import {
  crearAnotador,
  sumarPuntos,
  obtenerCarta,
} from '../../src/domain/index.js';

function crearMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
    _map: map,
  };
}

describe('session-storage-adapter.js — Persistencia defensiva en sessionStorage', () => {
  it('guarda, carga y limpia una mano válida en povtruco:v1:mano', () => {
    const storage = crearMemoryStorage();
    const adaptador = crearAdaptadorPersistencia(storage);

    const mano = [
      obtenerCarta(7, 'oro'),
      obtenerCarta(5, 'oro'),
      obtenerCarta(1, 'espada'),
    ];

    assert.equal(adaptador.cargarMano(), null);
    assert.equal(adaptador.guardarMano(mano), true);
    assert.equal(storage._map.has(CLAVE_MANO), true);

    const cargada = adaptador.cargarMano();
    assert.ok(cargada);
    assert.equal(cargada.length, 3);
    assert.deepEqual(
      cargada.map((c) => c.id),
      ['7-oro', '5-oro', '1-espada']
    );

    assert.equal(adaptador.limpiarMano(), true);
    assert.equal(adaptador.cargarMano(), null);
  });

  it('guarda y carga un anotador válido incluyendo historial en povtruco:v1:anotador', () => {
    const storage = crearMemoryStorage();
    const adaptador = crearAdaptadorPersistencia(storage);

    let estado = crearAnotador();
    estado = sumarPuntos(estado, 'nosotros', 16);
    estado = sumarPuntos(estado, 'ellos', 4);

    assert.equal(adaptador.guardarAnotador(estado), true);
    assert.equal(storage._map.has(CLAVE_ANOTADOR), true);

    const cargado = adaptador.cargarAnotador();
    assert.equal(cargado.equipos.nosotros.puntos, 16);
    assert.equal(cargado.equipos.nosotros.zona, 'buenas');
    assert.equal(cargado.equipos.ellos.puntos, 4);
    assert.equal(cargado.historial.length, 2);
    assert.equal(cargado.puedeDeshacer, true);
  });

  it('degrada de forma segura ante storage ausente (null)', () => {
    const adaptador = crearAdaptadorPersistencia(null);

    assert.equal(adaptador.cargarMano(), null);
    assert.equal(adaptador.guardarMano([{ numero: 1, palo: 'espada' }, { numero: 2, palo: 'oro' }, { numero: 3, palo: 'copa' }]), false);
    assert.equal(adaptador.limpiarMano(), false);

    const anotador = adaptador.cargarAnotador();
    assert.equal(anotador.equipos.nosotros.puntos, 0);
    assert.equal(anotador.equipos.ellos.puntos, 0);
    assert.equal(adaptador.guardarAnotador(anotador), false);
  });

  it('degrada sin lanzar excepciones ante SecurityError y QuotaExceededError', () => {
    const storageBloqueado = {
      getItem() {
        const err = new Error('Blocked');
        err.name = 'SecurityError';
        throw err;
      },
      setItem() {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      },
      removeItem() {
        const err = new Error('Blocked');
        err.name = 'SecurityError';
        throw err;
      },
    };

    const adaptador = crearAdaptadorPersistencia(storageBloqueado);
    assert.equal(adaptador.cargarMano(), null);
    assert.equal(adaptador.guardarMano([
      { numero: 1, palo: 'espada' },
      { numero: 2, palo: 'oro' },
      { numero: 3, palo: 'copa' },
    ]), false);
    assert.equal(adaptador.limpiarMano(), false);

    const anotador = adaptador.cargarAnotador();
    assert.equal(anotador.equipos.nosotros.puntos, 0);
    assert.equal(adaptador.guardarAnotador(anotador), false);
  });

  it('descarta JSON truncado, 8 de oro, duplicados, puntajes fuera de 0..30 y payloads XSS', () => {
    const storage = crearMemoryStorage();
    const adaptador = crearAdaptadorPersistencia(storage);

    const manosCorruptas = [
      '[{"numero": 1, "palo":',
      JSON.stringify([
        { numero: 8, palo: 'oro' },
        { numero: 1, palo: 'espada' },
        { numero: 2, palo: 'copa' },
      ]),
      JSON.stringify([
        { numero: 1, palo: 'espada' },
        { numero: 1, palo: 'espada' },
        { numero: 2, palo: 'copa' },
      ]),
      JSON.stringify([
        { numero: 1, palo: '<script>alert(1)</script>' },
        { numero: 2, palo: '<img src=x onerror=alert(1)>' },
        { numero: 3, palo: 'oro' },
      ]),
    ];

    for (const raw of manosCorruptas) {
      storage.setItem(CLAVE_MANO, raw);
      assert.equal(adaptador.cargarMano(), null);
    }

    const anotadoresCorruptos = [
      '{"nosotros": 10',
      JSON.stringify({ nosotros: -1, ellos: 0, historial: [] }),
      JSON.stringify({ nosotros: 31, ellos: 0, historial: [] }),
      JSON.stringify({ nosotros: '<script>1</script>', ellos: 0, historial: [] }),
      JSON.stringify({ nosotros: 10, ellos: 5, historial: [{ nosotros: 99, ellos: 0 }] }),
    ];

    for (const raw of anotadoresCorruptos) {
      storage.setItem(CLAVE_ANOTADOR, raw);
      const recuperado = adaptador.cargarAnotador();
      assert.equal(recuperado.equipos.nosotros.puntos, 0);
      assert.equal(recuperado.equipos.ellos.puntos, 0);
      assert.equal(recuperado.historial.length, 0);
    }
  });
});
