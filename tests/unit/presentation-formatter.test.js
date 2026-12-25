import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  formatearNombreCarta,
  formatearNivelJerarquia,
  sanitizarAvisoUI,
  construirVistaEvaluacion,
  construirVistaAnotador,
} from '../../src/adapters/presentation-formatter.js';
import {
  evaluarMano,
  crearAnotador,
  sumarPuntos,
} from '../../src/domain/index.js';

describe('presentation-formatter.js — Evaluación de mano y anti-XSS (US1)', () => {
  it('formatea nombres de cartas y los 14 niveles de jerarquía (0..13)', () => {
    assert.equal(formatearNombreCarta({ numero: 1, palo: 'espada' }), '1 de Espada');
    assert.equal(formatearNombreCarta({ numero: 7, palo: 'oro' }), '7 de Oro');

    for (let peso = 0; peso <= 13; peso += 1) {
      const nivel = formatearNivelJerarquia(peso);
      assert.equal(nivel.peso, peso);
      assert.match(nivel.etiquetaNivel, new RegExp(`^Nivel ${peso}/13 — `));
      assert.ok(['alta', 'media', 'baja'].includes(nivel.categoriaFuerza));
    }

    assert.throws(() => formatearNivelJerarquia(14), RangeError);
    assert.throws(() => formatearNivelJerarquia(-1), RangeError);
  });

  it('formatea envido sin Flor (incluyendo 3 del mismo palo con figuras y 3 palos distintos)', () => {
    const evalTresMismoPalo = evaluarMano([
      { numero: 12, palo: 'oro' },
      { numero: 7, palo: 'oro' },
      { numero: 5, palo: 'oro' },
    ]);
    const vm1 = construirVistaEvaluacion(evalTresMismoPalo);
    assert.equal(vm1.envido.puntos, 32);
    assert.equal(vm1.envido.tieneEnvidoDePalo, true);
    assert.doesNotMatch(vm1.envido.descripcion.toLowerCase(), /flor/);

    const evalTresDistintos = evaluarMano([
      { numero: 12, palo: 'oro' },
      { numero: 6, palo: 'copa' },
      { numero: 1, palo: 'espada' },
    ]);
    const vm2 = construirVistaEvaluacion(evalTresDistintos);
    assert.equal(vm2.envido.puntos, 6);
    assert.equal(vm2.envido.tieneEnvidoDePalo, false);
    assert.doesNotMatch(vm2.envido.descripcion.toLowerCase(), /flor/);
  });

  it('particiona exactamente 39 cartas en mata/empata/pierde y cubre extremos 4 y 1 de espada', () => {
    const evaluacion = evaluarMano([
      { numero: 4, palo: 'oro' },
      { numero: 1, palo: 'espada' },
      { numero: 7, palo: 'copa' },
    ]);

    // Extremo 4 (peso 0)
    const vmCuatro = construirVistaEvaluacion(evaluacion, '4-oro');
    assert.equal(vmCuatro.aQueMata.peso, 0);
    assert.equal(vmCuatro.aQueMata.mata.cantidad, 0);
    assert.equal(vmCuatro.aQueMata.empata.cantidad, 3);
    assert.equal(vmCuatro.aQueMata.pierde.cantidad, 36);
    assert.equal(
      vmCuatro.aQueMata.mata.cantidad +
        vmCuatro.aQueMata.empata.cantidad +
        vmCuatro.aQueMata.pierde.cantidad,
      39
    );
    assert.equal(vmCuatro.aQueMata.mata.etiquetaVacia, 'No mata a ninguna carta');

    // Extremo 1 de espada (peso 13)
    const vmAncho = construirVistaEvaluacion(evaluacion, '1-espada');
    assert.equal(vmAncho.aQueMata.peso, 13);
    assert.equal(vmAncho.aQueMata.mata.cantidad, 39);
    assert.equal(vmAncho.aQueMata.empata.cantidad, 0);
    assert.equal(vmAncho.aQueMata.pierde.cantidad, 0);
    assert.equal(vmAncho.aQueMata.empata.etiquetaVacia, 'No empata con ninguna carta');
    assert.equal(vmAncho.aQueMata.pierde.etiquetaVacia, 'No pierde ante ninguna carta');
  });

  it('sanitiza payloads XSS en avisos y etiquetas externas', () => {
    const xss = '<script>alert("xss")</script><img src=x onerror=alert(1)>';
    const limpio = sanitizarAvisoUI(xss);
    assert.doesNotMatch(limpio, /[<>"'`]/);

    const cartaSucia = formatearNombreCarta({ numero: 7, palo: '<script>oro</script>' });
    assert.doesNotMatch(cartaSucia, /[<>"'`]/);
  });
});

describe('presentation-formatter.js — ModeloVistaAnotador 0–30 y fósforos (US2)', () => {
  it('genera etiquetas de zona independientes del color, 3 cajas de fósforos con alt y flags de límites', () => {
    const inicial = construirVistaAnotador(crearAnotador());
    assert.equal(inicial.nosotros.etiquetaZona, 'Malas (0–15)');
    assert.equal(inicial.nosotros.puedeSumar, true);
    assert.equal(inicial.nosotros.puedeRestar, false);
    assert.equal(inicial.puedeDeshacer, false);
    assert.equal(inicial.ganador, null);
    assert.equal(inicial.nosotros.cajasFosforos.length, 3);
    assert.deepEqual(
      inicial.nosotros.cajasFosforos.map((c) => c.cantidad),
      [0, 0, 0]
    );
    assert.match(inicial.nosotros.cajasFosforos[0].imagen, /app\/img\/fosforo0\.png$/);
    assert.match(inicial.nosotros.cajasFosforos[0].alt, /Nosotros.*0 fósforos.*malas/);

    // 16 puntos -> Buenas (16–30), tramo 1 en caja 1
    const enBuenas = construirVistaAnotador(sumarPuntos(crearAnotador(), 'nosotros', 16));
    assert.equal(enBuenas.nosotros.etiquetaZona, 'Buenas (16–30)');
    assert.deepEqual(
      enBuenas.nosotros.cajasFosforos.map((c) => c.cantidad),
      [1, 0, 0]
    );
    assert.match(enBuenas.nosotros.cajasFosforos[0].imagen, /app\/img\/fosforo1\.png$/);
    assert.match(enBuenas.nosotros.cajasFosforos[0].alt, /1 fósforo en buenas/);
    assert.equal(enBuenas.puedeDeshacer, true);

    // 30 puntos -> Ganador, 3 cajas de 5 fósforos, puedeSumar === false
    const ganado = construirVistaAnotador(sumarPuntos(crearAnotador(), 'ellos', 30));
    assert.equal(ganado.ganador, 'ellos');
    assert.match(ganado.mensajeGanador, /Ellos.*30 puntos/);
    assert.equal(ganado.ellos.puedeSumar, false);
    assert.equal(ganado.ellos.puedeRestar, true);
    assert.deepEqual(
      ganado.ellos.cajasFosforos.map((c) => c.cantidad),
      [5, 5, 5]
    );
    assert.match(ganado.ellos.cajasFosforos[2].imagen, /app\/img\/fosforo5\.png$/);
  });
});
