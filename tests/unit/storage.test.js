import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  sanitizarTextoSeguro,
  serializarMano,
  deserializarMano,
  serializarAnotador,
  deserializarAnotador,
  cargarDesdeStorage,
  guardarEnStorage,
} from '../../src/domain/storage.js';
import { crearMano } from '../../src/domain/hand.js';
import { crearAnotador, sumarPuntos } from '../../src/domain/scoreboard.js';

/**
 * Crea un mock en memoria compatible con la interfaz Web Storage (sessionStorage).
 */
function crearStorageMock(datosIniciales = {}) {
  const mapa = new Map(Object.entries(datosIniciales));
  return {
    getItem(clave) {
      return mapa.has(clave) ? mapa.get(clave) : null;
    },
    setItem(clave, valor) {
      mapa.set(clave, String(valor));
    },
    removeItem(clave) {
      mapa.delete(clave);
    },
  };
}

describe('storage.js — sanitizarTextoSeguro (prevención XSS)', () => {
  it('neutraliza payloads XSS, etiquetas HTML, comillas, backticks y caracteres de control', () => {
    const payloads = [
      '<script>alert(1)</script>',
      '" onmouseover="alert(1)"',
      "' onclick='evil()'",
      '<img src=x onerror=`alert(1)`>',
      'Nosotros\u0000\u0007\u001F\u007FEquipo',
    ];

    for (const payload of payloads) {
      const seguro = sanitizarTextoSeguro(payload);
      assert.strictEqual(typeof seguro, 'string');
      assert.doesNotMatch(seguro, /[<>"'`]/);
      assert.doesNotMatch(seguro, /[\u0000-\u001F\u007F]/);
    }
  });

  it('respeta maxLongitud por defecto (64) y personalizado, y degrada a string vacío ante no-strings', () => {
    const largo = 'a'.repeat(100);
    assert.strictEqual(sanitizarTextoSeguro(largo).length, 64);
    assert.strictEqual(sanitizarTextoSeguro(largo, 12).length, 12);
    assert.strictEqual(sanitizarTextoSeguro('  Nosotros  '), 'Nosotros');

    for (const noString of [null, undefined, 123, {}, []]) {
      assert.strictEqual(sanitizarTextoSeguro(noString), '');
    }
  });
});

describe('storage.js — Serialización y deserialización segura de Mano', () => {
  it('realiza round-trip limpio de una mano válida y solo persiste { numero, palo }', () => {
    const manoOriginal = crearMano([
      { numero: 1, palo: 'espada' },
      { numero: 7, palo: 'oro' },
      { numero: 4, palo: 'copa' },
    ]);

    const json = serializarMano(manoOriginal);
    const parseado = JSON.parse(json);
    assert.deepStrictEqual(parseado, [
      { numero: 1, palo: 'espada' },
      { numero: 7, palo: 'oro' },
      { numero: 4, palo: 'copa' },
    ]);

    const restaurada = deserializarMano(json);
    assert.deepStrictEqual(restaurada, manoOriginal);
    assert.strictEqual(Object.isFrozen(restaurada), true);
  });

  it('degrada a null sin lanzar excepciones ante JSON corrupto, vacío, cartas inválidas o tipos erróneos', () => {
    const entradasInvalidas = [
      null,
      undefined,
      '',
      '   ',
      '{malformed json',
      'null',
      '{}',
      '[]',
      JSON.stringify([{ numero: 1, palo: 'espada' }]), // menos de 3 cartas
      JSON.stringify([
        { numero: 8, palo: 'oro' },
        { numero: 1, palo: 'espada' },
        { numero: 2, palo: 'basto' },
      ]), // 8 inválido
      JSON.stringify([
        { numero: 9, palo: 'copa' },
        { numero: 1, palo: 'espada' },
        { numero: 2, palo: 'basto' },
      ]), // 9 inválido
      JSON.stringify([
        { numero: '1', palo: 'espada' },
        { numero: 7, palo: 'oro' },
        { numero: 4, palo: 'copa' },
      ]), // número como string
      JSON.stringify([
        { numero: 1, palo: 'espada' },
        { numero: 1, palo: 'espada' },
        { numero: 4, palo: 'copa' },
      ]), // duplicada
      JSON.stringify([
        { numero: 1, palo: '<script>alert(1)</script>' },
        { numero: 7, palo: 'oro' },
        { numero: 4, palo: 'copa' },
      ]), // XSS en palo
    ];

    for (const entrada of entradasInvalidas) {
      assert.strictEqual(deserializarMano(entrada), null);
    }
  });
});

describe('storage.js — Serialización y deserialización segura del Anotador', () => {
  it('realiza round-trip exacto del anotador incluyendo historial de deshacer', () => {
    let estado = crearAnotador();
    estado = sumarPuntos(estado, 'nosotros', 15);
    estado = sumarPuntos(estado, 'nosotros', 1); // 16 buenas
    estado = sumarPuntos(estado, 'ellos', 10);

    const json = serializarAnotador(estado);
    const restaurado = deserializarAnotador(json);

    assert.deepStrictEqual(restaurado, estado);
    assert.strictEqual(restaurado.equipos.nosotros.puntos, 16);
    assert.strictEqual(restaurado.equipos.nosotros.zona, 'buenas');
    assert.strictEqual(restaurado.equipos.ellos.puntos, 10);
    assert.strictEqual(restaurado.historial.length, 3);
    assert.strictEqual(restaurado.puedeDeshacer, true);
    assert.strictEqual(Object.isFrozen(restaurado), true);
  });

  it('degrada de forma segura a anotador 0–0 ante datos corruptos, fuera de rango o tipos erróneos', () => {
    const limpio = crearAnotador();
    const entradasCorruptas = [
      null,
      undefined,
      '',
      '{not-json',
      '[]',
      JSON.stringify({ nosotros: -5, ellos: 0, historial: [] }),
      JSON.stringify({ nosotros: 45, ellos: 0, historial: [] }),
      JSON.stringify({ nosotros: '15', ellos: 0, historial: [] }),
      JSON.stringify({ nosotros: 10, ellos: 10, historial: 'no-es-array' }),
      JSON.stringify({ nosotros: 10, ellos: 10, historial: [{ nosotros: -1, ellos: 0 }] }),
      JSON.stringify({ nosotros: 10, ellos: 10, historial: [{ nosotros: '5', ellos: 0 }] }),
      JSON.stringify({ nosotros: '<script>', ellos: 0, historial: [] }),
    ];

    for (const entrada of entradasCorruptas) {
      const restaurado = deserializarAnotador(entrada);
      assert.deepStrictEqual(restaurado, limpio);
    }
  });
});

describe('storage.js — Helpers agnósticos cargarDesdeStorage y guardarEnStorage', () => {
  it('guarda y carga correctamente usando un storage mock compatible con sessionStorage', () => {
    const storage = crearStorageMock();
    const mano = crearMano([
      { numero: 1, palo: 'basto' },
      { numero: 7, palo: 'espada' },
      { numero: 3, palo: 'oro' },
    ]);

    const ok = guardarEnStorage(storage, 'povtruco:mano', mano, serializarMano);
    assert.strictEqual(ok, true);

    const cargada = cargarDesdeStorage(storage, 'povtruco:mano', deserializarMano, null);
    assert.deepStrictEqual(cargada, mano);
  });

  it('devuelve fallback ante datos corruptos, clave ausente o errores de acceso/cuota', () => {
    const storageCorrupto = crearStorageMock({ 'povtruco:mano': '{roto' });
    assert.strictEqual(
      cargarDesdeStorage(storageCorrupto, 'povtruco:mano', deserializarMano, null),
      null
    );
    assert.strictEqual(
      cargarDesdeStorage(storageCorrupto, 'clave:inexistente', deserializarMano, 'fallback'),
      'fallback'
    );

    const storageQueFalla = {
      getItem() {
        throw new Error('SecurityError: storage bloqueado');
      },
      setItem() {
        throw new Error('QuotaExceededError: cuota excedida');
      },
    };

    const anotadorFallback = crearAnotador();
    assert.deepStrictEqual(
      cargarDesdeStorage(storageQueFalla, 'povtruco:anotador', deserializarAnotador, anotadorFallback),
      anotadorFallback
    );
    assert.strictEqual(
      guardarEnStorage(storageQueFalla, 'povtruco:anotador', anotadorFallback, serializarAnotador),
      false
    );
    assert.strictEqual(guardarEnStorage(null, 'k', anotadorFallback, serializarAnotador), false);
    assert.strictEqual(
      cargarDesdeStorage(null, 'k', deserializarMano, 'sin-storage'),
      'sin-storage'
    );
  });
});
