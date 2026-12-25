import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  obtenerCatalogoCartasPorPalo,
  crearAdaptadorManoManual,
} from '../../src/adapters/manual-hand-adapter.js';
import { crearMesaStore } from '../../src/adapters/mesa-store.js';

describe('Contrato HandInputAdapter hacia 003-escaner-cartas (sin cámara ni OCR)', () => {
  it('(a) ManualHandAdapter cumple HandInputAdapter, expone 40 cartas y emite origen "manual"', () => {
    const catalogo = obtenerCatalogoCartasPorPalo();
    assert.equal(catalogo.length, 4);
    assert.equal(
      catalogo.reduce((acc, grupo) => acc + grupo.cartas.length, 0),
      40
    );

    const adapter = crearAdaptadorManoManual();
    assert.equal(adapter.tipo, 'manual');
    assert.equal(adapter.disponible(), true);

    let recibido = null;
    adapter.iniciar((res) => {
      recibido = res;
    });

    adapter.alternarCarta(7, 'oro');
    adapter.alternarCarta(5, 'oro');
    adapter.alternarCarta(1, 'espada');

    const confirmacion = adapter.confirmar();
    assert.equal(confirmacion.ok, true);
    assert.ok(recibido);
    assert.equal(recibido.origen, 'manual');
    assert.equal(recibido.completa, true);
    assert.equal(recibido.cartas.length, 3);

    adapter.detener();
  });

  it('(b) Mock scanner entregando 3 cartas válidas produce evaluación idéntica a entrada manual', () => {
    const storeManual = crearMesaStore({ storage: null });
    const storeScanner = crearMesaStore({ storage: null });

    const manualAdapter = crearAdaptadorManoManual();
    manualAdapter.iniciar((res) => storeManual.aplicarEntradaMano(res));
    manualAdapter.alternarCarta(7, 'oro');
    manualAdapter.alternarCarta(5, 'oro');
    manualAdapter.alternarCarta(1, 'espada');
    manualAdapter.confirmar();

    /** Mock mínimo del futuro adaptador 003-escaner-cartas */
    const mockScannerAdapter = {
      tipo: 'scanner',
      disponible: () => true,
      iniciar(onResultado) {
        onResultado(
          Object.freeze({
            origen: 'scanner',
            cartas: Object.freeze([
              { numero: 7, palo: 'oro', confianza: 0.99 },
              { numero: 5, palo: 'oro', confianza: 0.95 },
              { numero: 1, palo: 'espada', confianza: 0.98 },
            ]),
            completa: true,
          })
        );
      },
      detener() {},
    };

    mockScannerAdapter.iniciar((res) => storeScanner.aplicarEntradaMano(res));

    assert.equal(storeScanner.obtenerEstado().vistaActiva, 'evaluacion');
    assert.deepEqual(
      storeScanner.obtenerEstado().evaluacion,
      storeManual.obtenerEstado().evaluacion
    );
  });

  it('(c) rechaza de forma segura cartas inválidas (8 de oro) o duplicadas emitidas por mock OCR', () => {
    const store = crearMesaStore({ storage: null });

    const resInvalida = store.aplicarEntradaMano({
      origen: 'scanner',
      cartas: [
        { numero: 8, palo: 'oro' },
        { numero: 5, palo: 'oro' },
        { numero: 1, palo: 'espada' },
      ],
      completa: true,
    });
    assert.equal(resInvalida.ok, false);
    assert.equal(store.obtenerEstado().vistaActiva, 'selector');
    assert.equal(store.obtenerEstado().manoConfirmada, null);

    const resDuplicada = store.aplicarEntradaMano({
      origen: 'scanner',
      cartas: [
        { numero: 1, palo: 'espada' },
        { numero: 1, palo: 'espada' },
        { numero: 5, palo: 'oro' },
      ],
      completa: true,
    });
    assert.equal(resDuplicada.ok, false);
    assert.equal(store.obtenerEstado().vistaActiva, 'selector');
    assert.equal(store.obtenerEstado().manoConfirmada, null);
  });

  it('(d) scanner-fallback precarga 0..2 cartas válidas únicas en seleccionEnCurso y navega a selector', () => {
    const store = crearMesaStore({ storage: null, vistaInicial: 'anotador' });

    const resFallback = store.aplicarEntradaMano({
      origen: 'scanner-fallback',
      cartas: [
        { numero: 1, palo: 'espada', confianza: 0.92 },
        { numero: 8, palo: 'oro', confianza: 0.3 }, // inválida: debe descartarse
        { numero: 1, palo: 'espada', confianza: 0.8 }, // duplicada: debe descartarse
        { numero: 7, palo: 'oro', confianza: 0.88 },
        { numero: 3, palo: 'copa', confianza: 0.7 }, // excede precarga parcial 0..2
      ],
      completa: false,
    });

    assert.equal(resFallback.ok, true);
    assert.equal(resFallback.fallback, true);
    assert.equal(store.obtenerEstado().vistaActiva, 'selector');
    assert.deepEqual(
      store.obtenerEstado().seleccionEnCurso.map((c) => c.id),
      ['1-espada', '7-oro']
    );

    // El usuario completa manualmente la tercera carta y evalúa sin fricción
    store.alternarCartaSeleccion(5, 'oro');
    const confirmada = store.confirmarMano();
    assert.equal(confirmada.ok, true);
    assert.equal(store.obtenerEstado().vistaActiva, 'evaluacion');
    assert.equal(store.obtenerEstado().evaluacion?.envido.puntos, 32);
  });
});
