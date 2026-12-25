import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  PUNTAJE_MINIMO,
  PUNTAJE_LIMITE_MALAS,
  PUNTAJE_INICIO_BUENAS,
  PUNTAJE_MAXIMO,
  EQUIPOS,
  clasificarZona,
  crearAnotador,
  sumarPuntos,
  restarPuntos,
  deshacer,
  reiniciarAnotador,
} from '../../src/domain/scoreboard.js';

describe('scoreboard.js — Constantes y clasificación de zonas (0–30)', () => {
  it('expone constantes exactas y congeladas para modalidad 30 puntos', () => {
    assert.strictEqual(PUNTAJE_MINIMO, 0);
    assert.strictEqual(PUNTAJE_LIMITE_MALAS, 15);
    assert.strictEqual(PUNTAJE_INICIO_BUENAS, 16);
    assert.strictEqual(PUNTAJE_MAXIMO, 30);
    assert.deepStrictEqual(EQUIPOS, ['nosotros', 'ellos']);
    assert.strictEqual(Object.isFrozen(EQUIPOS), true);
  });

  it('clasifica correctamente límites exactos 0, 15 (malas) y 16, 30 (buenas)', () => {
    assert.strictEqual(clasificarZona(0), 'malas');
    assert.strictEqual(clasificarZona(15), 'malas');
    assert.strictEqual(clasificarZona(16), 'buenas');
    assert.strictEqual(clasificarZona(30), 'buenas');
  });

  it('rechaza puntajes fuera de rango o tipos no enteros en clasificarZona', () => {
    for (const invalido of [-1, 31, 15.5, Number.NaN, Infinity, '15', null, undefined]) {
      assert.throws(() => clasificarZona(invalido));
    }
  });
});

describe('scoreboard.js — Creación y reinicio inmutable', () => {
  it('crea un anotador inicial 0–0 en malas con historial vacío y congelado', () => {
    const estado = crearAnotador();

    assert.strictEqual(estado.equipos.nosotros.puntos, 0);
    assert.strictEqual(estado.equipos.nosotros.zona, 'malas');
    assert.strictEqual(estado.equipos.nosotros.gano, false);

    assert.strictEqual(estado.equipos.ellos.puntos, 0);
    assert.strictEqual(estado.equipos.ellos.zona, 'malas');
    assert.strictEqual(estado.equipos.ellos.gano, false);

    assert.strictEqual(estado.ganador, null);
    assert.deepStrictEqual(estado.historial, []);
    assert.strictEqual(estado.puedeDeshacer, false);

    assert.strictEqual(Object.isFrozen(estado), true);
    assert.strictEqual(Object.isFrozen(estado.equipos), true);
    assert.strictEqual(Object.isFrozen(estado.equipos.nosotros), true);
    assert.strictEqual(Object.isFrozen(estado.equipos.ellos), true);
    assert.strictEqual(Object.isFrozen(estado.historial), true);
  });

  it('acepta puntajes iniciales válidos y detecta zona y ganador', () => {
    const estado = crearAnotador({ nosotros: 15, ellos: 30 });

    assert.strictEqual(estado.equipos.nosotros.puntos, 15);
    assert.strictEqual(estado.equipos.nosotros.zona, 'malas');
    assert.strictEqual(estado.equipos.nosotros.gano, false);

    assert.strictEqual(estado.equipos.ellos.puntos, 30);
    assert.strictEqual(estado.equipos.ellos.zona, 'buenas');
    assert.strictEqual(estado.equipos.ellos.gano, true);
    assert.strictEqual(estado.ganador, 'ellos');
  });

  it('rechaza puntajes iniciales inválidos en crearAnotador', () => {
    for (const invalido of [
      null,
      [],
      { nosotros: -1, ellos: 0 },
      { nosotros: 0, ellos: 31 },
      { nosotros: '10', ellos: 0 },
      { nosotros: 1.5, ellos: 0 },
      { nosotros: Number.NaN, ellos: 0 },
    ]) {
      assert.throws(() => crearAnotador(invalido));
    }
  });

  it('reiniciarAnotador devuelve un estado limpio 0–0 con historial vacío', () => {
    const reiniciado = reiniciarAnotador();
    assert.strictEqual(reiniciado.equipos.nosotros.puntos, 0);
    assert.strictEqual(reiniciado.equipos.ellos.puntos, 0);
    assert.strictEqual(reiniciado.ganador, null);
    assert.deepStrictEqual(reiniciado.historial, []);
    assert.strictEqual(reiniciado.puedeDeshacer, false);
    assert.strictEqual(Object.isFrozen(reiniciado), true);
  });
});

describe('scoreboard.js — Suma, resta, límites (0, 15, 16, 30) y no-ops', () => {
  it('maneja transición exacta de malas (15) a buenas (16) y viceversa', () => {
    let estado = crearAnotador({ nosotros: 15, ellos: 0 });
    assert.strictEqual(estado.equipos.nosotros.zona, 'malas');

    estado = sumarPuntos(estado, 'nosotros');
    assert.strictEqual(estado.equipos.nosotros.puntos, 16);
    assert.strictEqual(estado.equipos.nosotros.zona, 'buenas');
    assert.strictEqual(estado.puedeDeshacer, true);

    estado = restarPuntos(estado, 'nosotros');
    assert.strictEqual(estado.equipos.nosotros.puntos, 15);
    assert.strictEqual(estado.equipos.nosotros.zona, 'malas');
  });

  it('impide negativos al restar desde 0 y no ensucia el historial (no-op)', () => {
    const inicial = crearAnotador();
    const trasRestarUno = restarPuntos(inicial, 'nosotros', 1);
    const trasRestarCinco = restarPuntos(inicial, 'ellos', 5);

    assert.strictEqual(trasRestarUno, inicial);
    assert.strictEqual(trasRestarCinco, inicial);
    assert.strictEqual(trasRestarUno.equipos.nosotros.puntos, 0);
    assert.strictEqual(trasRestarUno.historial.length, 0);
    assert.strictEqual(trasRestarUno.puedeDeshacer, false);
  });

  it('acota restas que exceden el puntaje actual exactamente a 0', () => {
    const estado = crearAnotador({ nosotros: 2, ellos: 5 });
    const siguiente = restarPuntos(estado, 'nosotros', 5);

    assert.strictEqual(siguiente.equipos.nosotros.puntos, 0);
    assert.strictEqual(siguiente.equipos.ellos.puntos, 5);
    assert.strictEqual(siguiente.historial.length, 1);
    assert.deepStrictEqual(siguiente.historial[0], { nosotros: 2, ellos: 5 });
  });

  it('acota sumas al máximo 30 sin desborde, marca ganador y hace no-op si ya está en 30', () => {
    const casiGanador = crearAnotador({ nosotros: 29, ellos: 10 });
    const ganador = sumarPuntos(casiGanador, 'nosotros', 3);

    assert.strictEqual(ganador.equipos.nosotros.puntos, 30);
    assert.strictEqual(ganador.equipos.nosotros.zona, 'buenas');
    assert.strictEqual(ganador.equipos.nosotros.gano, true);
    assert.strictEqual(ganador.ganador, 'nosotros');
    assert.strictEqual(ganador.historial.length, 1);
    assert.deepStrictEqual(ganador.historial[0], { nosotros: 29, ellos: 10 });

    const trasExceder = sumarPuntos(ganador, 'nosotros', 1);
    const trasExcederVarios = sumarPuntos(ganador, 'nosotros', 5);
    assert.strictEqual(trasExceder, ganador);
    assert.strictEqual(trasExcederVarios, ganador);
    assert.strictEqual(trasExceder.historial.length, 1);
  });

  it('rechaza equipo inválido o cantidad no entera / no positiva', () => {
    const estado = crearAnotador({ nosotros: 10, ellos: 10 });

    for (const equipoInvalido of ['otro', '', 'NOSOTROS', null, undefined, 1]) {
      assert.throws(() => sumarPuntos(estado, equipoInvalido, 1));
      assert.throws(() => restarPuntos(estado, equipoInvalido, 1));
    }

    for (const cantidadInvalida of [0, -1, -5, 1.5, Number.NaN, Infinity, '1', null]) {
      assert.throws(() => sumarPuntos(estado, 'nosotros', cantidadInvalida));
      assert.throws(() => restarPuntos(estado, 'nosotros', cantidadInvalida));
    }
  });
});

describe('scoreboard.js — Deshacer (undo) paso a paso e inmutabilidad', () => {
  it('deshace paso a paso incluyendo retorno 16 → 15 (buenas a malas) y limpieza de ganador', () => {
    const e0 = crearAnotador({ nosotros: 15, ellos: 29 });
    const e1 = sumarPuntos(e0, 'nosotros', 1); // nosotros: 16 (buenas)
    const e2 = sumarPuntos(e1, 'ellos', 1); // ellos: 30 (ganador)
    const e3 = sumarPuntos(e2, 'ellos', 2); // no-op en tope 30

    assert.strictEqual(e3, e2);
    assert.strictEqual(e2.equipos.nosotros.zona, 'buenas');
    assert.strictEqual(e2.ganador, 'ellos');
    assert.strictEqual(e2.historial.length, 2);

    const u1 = deshacer(e3);
    assert.strictEqual(u1.equipos.ellos.puntos, 29);
    assert.strictEqual(u1.equipos.ellos.gano, false);
    assert.strictEqual(u1.ganador, null);
    assert.strictEqual(u1.equipos.nosotros.puntos, 16);
    assert.strictEqual(u1.equipos.nosotros.zona, 'buenas');
    assert.strictEqual(u1.historial.length, 1);
    assert.strictEqual(u1.puedeDeshacer, true);

    const u2 = deshacer(u1);
    assert.strictEqual(u2.equipos.nosotros.puntos, 15);
    assert.strictEqual(u2.equipos.nosotros.zona, 'malas');
    assert.strictEqual(u2.equipos.ellos.puntos, 29);
    assert.strictEqual(u2.historial.length, 0);
    assert.strictEqual(u2.puedeDeshacer, false);

    // Undo seguro con historial vacío (no-op)
    const u3 = deshacer(u2);
    assert.strictEqual(u3, u2);
    assert.strictEqual(u3.puedeDeshacer, false);
  });

  it('mantiene inmutables y congelados todos los estados previos y entradas del historial', () => {
    const e0 = crearAnotador();
    const e1 = sumarPuntos(e0, 'nosotros', 3);
    const e2 = sumarPuntos(e1, 'ellos', 2);
    const e3 = deshacer(e2);

    assert.strictEqual(e0.equipos.nosotros.puntos, 0);
    assert.strictEqual(e1.equipos.nosotros.puntos, 3);
    assert.strictEqual(e1.equipos.ellos.puntos, 0);
    assert.strictEqual(e2.equipos.ellos.puntos, 2);
    assert.strictEqual(e3.equipos.ellos.puntos, 0);

    for (const st of [e0, e1, e2, e3]) {
      assert.strictEqual(Object.isFrozen(st), true);
      assert.strictEqual(Object.isFrozen(st.equipos), true);
      assert.strictEqual(Object.isFrozen(st.equipos.nosotros), true);
      assert.strictEqual(Object.isFrozen(st.equipos.ellos), true);
      assert.strictEqual(Object.isFrozen(st.historial), true);
      for (const snap of st.historial) {
        assert.strictEqual(Object.isFrozen(snap), true);
      }
    }
  });
});
