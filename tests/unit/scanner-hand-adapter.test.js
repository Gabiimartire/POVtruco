import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { crearAdaptadorEscaner } from '../../src/adapters/scanner-hand-adapter.js';

function crearCameraStub({ disponible = true, iniciarResult = { ok: true }, log = [] } = {}) {
  let activa = false;
  let detenerCalls = 0;
  let iniciarCalls = 0;

  return {
    get detenerCalls() {
      return detenerCalls;
    },
    get iniciarCalls() {
      return iniciarCalls;
    },
    estaDisponible: () => disponible,
    estaActiva: () => activa,
    async iniciar() {
      iniciarCalls += 1;
      log.push('camera.iniciar');
      if (typeof iniciarResult === 'function') {
        const res = await iniciarResult();
        activa = Boolean(res?.ok);
        return res;
      }
      activa = Boolean(iniciarResult?.ok);
      return iniciarResult;
    },
    detener() {
      detenerCalls += 1;
      activa = false;
      log.push('camera.detener');
    },
    vincularVideo() {},
    capturarCuadro() {
      return null;
    },
  };
}

function crearOcrStub(resultadoCrudo) {
  return {
    nombre: 'mock-ocr',
    esLocal: true,
    disponible: () => true,
    async reconocerCuadro() {
      return typeof resultadoCrudo === 'function' ? resultadoCrudo() : resultadoCrudo;
    },
  };
}

const CUADRO_DUMMY = Object.freeze({
  width: 2,
  height: 2,
  data: new Uint8ClampedArray(16),
});

describe('scanner-hand-adapter.js — Máquina de estados, confirmación explícita y fallback 1 toque', () => {
  it('iniciar() no abre la cámara automáticamente y bloquea avance automático incluso en alta confianza', async () => {
    const camera = crearCameraStub();
    const ocrEngine = crearOcrStub({
      lecturas: [
        { numero: 1, palo: 'espada', confianza: 0.96 },
        { numero: 7, palo: 'oro', confianza: 0.94 },
        { numero: 5, palo: 'copa', confianza: 0.92 },
      ],
    });

    const adapter = crearAdaptadorEscaner({ camera, ocrEngine });
    const resultadosEmitidos = [];
    adapter.iniciar((res) => resultadosEmitidos.push(res));

    assert.equal(camera.iniciarCalls, 0);
    assert.equal(adapter.obtenerEstado().fase, 'inactivo');

    const act = await adapter.activarCamara();
    assert.equal(act.ok, true);
    assert.equal(adapter.obtenerEstado().fase, 'escaneando');

    const estadoTrasOcr = await adapter.procesarCuadro(CUADRO_DUMMY);
    assert.equal(estadoTrasOcr.fase, 'requiere-confirmacion');
    assert.equal(estadoTrasOcr.vistaPreviaLista, true);
    assert.equal(estadoTrasOcr.requiereConfirmacionExplicita, false);
    // Jamás avanza automáticamente sin confirmación explícita
    assert.equal(resultadosEmitidos.length, 0);
  });

  it('bloquea avance automático ante baja confianza, ambigüedad y duplicados, permitiendo corregir alternativas sin duplicar', async () => {
    const camera = crearCameraStub();
    const ocrEngine = crearOcrStub({
      lecturas: [
        {
          numero: 1,
          palo: 'espada',
          confianza: 0.72,
          alternativas: [{ numero: 7, palo: 'espada', confianza: 0.68 }],
        },
        { numero: 7, palo: 'oro', confianza: 0.85 },
        { numero: 7, palo: 'oro', confianza: 0.91 }, // duplicado
        { numero: 5, palo: 'copa', confianza: 0.95 },
      ],
    });

    const adapter = crearAdaptadorEscaner({ camera, ocrEngine });
    const emitidos = [];
    adapter.iniciar((res) => emitidos.push(res));
    await adapter.activarCamara();

    const estado = await adapter.procesarCuadro(CUADRO_DUMMY);
    assert.equal(estado.fase, 'requiere-confirmacion');
    assert.equal(estado.requiereConfirmacionExplicita, true);
    assert.equal(estado.vistaPreviaLista, false);
    assert.equal(emitidos.length, 0);

    // Bloquea elegir una alternativa que ya está en la mano (7 de oro)
    assert.equal(adapter.seleccionarAlternativa(0, { numero: 7, palo: 'oro' }), false);

    // Permite elegir alternativa válida no duplicada (7 de espada)
    assert.equal(adapter.seleccionarAlternativa(0, { numero: 7, palo: 'espada' }), true);
    assert.equal(adapter.obtenerEstado().candidatos[0].carta.id, '7-espada');
    assert.equal(adapter.obtenerEstado().candidatos[0].requiereRevision, false);
  });

  it('en modo > 3 cartas bloquea confirmarLectura hasta elegir exactamente 3 y permite descartar/reescanear', async () => {
    const log = [];
    const camera = crearCameraStub({ log });
    const ocrEngine = crearOcrStub({
      lecturas: [
        { numero: 1, palo: 'espada', confianza: 0.95 },
        { numero: 7, palo: 'oro', confianza: 0.94 },
        { numero: 5, palo: 'copa', confianza: 0.93 },
        { numero: 3, palo: 'basto', confianza: 0.92 },
      ],
    });

    const adapter = crearAdaptadorEscaner({ camera, ocrEngine });
    const emitidos = [];
    adapter.iniciar((res) => {
      log.push(`emit:${res.origen}`);
      emitidos.push(res);
    });
    await adapter.activarCamara();
    await adapter.procesarCuadro(CUADRO_DUMMY);

    // Sin seleccionar 3 -> confirmarLectura bloquea
    const falloConfirm = adapter.confirmarLectura();
    assert.equal(falloConfirm.ok, false);
    assert.equal(emitidos.length, 0);
    assert.equal(camera.detenerCalls, 0);

    assert.equal(adapter.alternarSeleccionCandidato('1-espada'), true);
    assert.equal(adapter.alternarSeleccionCandidato('7-oro'), true);
    assert.equal(adapter.alternarSeleccionCandidato('5-copa'), true);
    // Cuarta selección bloqueada
    assert.equal(adapter.alternarSeleccionCandidato('3-basto'), false);

    const okConfirm = adapter.confirmarLectura();
    assert.equal(okConfirm.ok, true);
    assert.equal(emitidos.length, 1);
    assert.equal(emitidos[0].origen, 'scanner');
    assert.equal(emitidos[0].completa, true);
    assert.deepEqual(
      emitidos[0].cartas.map((c) => `${c.numero}-${c.palo}`),
      ['1-espada', '7-oro', '5-copa']
    );
    // camera.detener() DEBE haberse invocado síncronamente ANTES de emitir
    assert.ok(log.indexOf('camera.detener') < log.indexOf('emit:scanner'));
    assert.equal(adapter.obtenerEstado().fase, 'liberado');
    assert.equal(adapter.obtenerEstado().camaraActiva, false);
  });

  it('descartarCandidato pasa a captura parcial y reescanear limpia candidatos', async () => {
    const camera = crearCameraStub();
    const ocrEngine = crearOcrStub({
      lecturas: [
        { numero: 1, palo: 'espada', confianza: 0.95 },
        { numero: 7, palo: 'oro', confianza: 0.94 },
        { numero: 5, palo: 'copa', confianza: 0.93 },
      ],
    });

    const adapter = crearAdaptadorEscaner({ camera, ocrEngine });
    adapter.iniciar(() => {});
    await adapter.activarCamara();
    await adapter.procesarCuadro(CUADRO_DUMMY);

    assert.equal(adapter.descartarCandidato('5-copa'), true);
    assert.equal(adapter.obtenerEstado().esCapturaParcial, true);
    assert.equal(adapter.obtenerEstado().candidatos.length, 2);
    assert.equal(adapter.confirmarLectura().ok, false);

    adapter.reescanear();
    assert.equal(adapter.obtenerEstado().fase, 'escaneando');
    assert.equal(adapter.obtenerEstado().candidatos.length, 0);
  });

  it('activarFallbackManual() desde las 6 fases activas libera cámara síncronamente ANTES de emitir y precarga 0..2 válidas', async () => {
    const fases = [
      'inactivo',
      'solicitando-permiso',
      'escaneando',
      'requiere-confirmacion',
      'no-disponible',
      'error',
    ];

    for (const faseObjetivo of fases) {
      const log = [];
      let resolverPermiso;

      const camera = crearCameraStub({
        disponible: faseObjetivo !== 'no-disponible',
        iniciarResult:
          faseObjetivo === 'solicitando-permiso'
            ? () =>
                new Promise((resolve) => {
                  resolverPermiso = resolve;
                })
            : faseObjetivo === 'error'
              ? { ok: false, codigo: 'permiso-denegado', mensaje: 'Permiso denegado.' }
              : { ok: true },
        log,
      });

      const ocrEngine = crearOcrStub({
        lecturas: [
          { numero: 1, palo: 'espada', confianza: 0.92 },
          { numero: 8, palo: 'oro', confianza: 0.99 }, // inválida
          { numero: 7, palo: 'oro', confianza: 0.88 },
          { numero: 5, palo: 'copa', confianza: 0.7 }, // excede 2 en fallback
        ],
      });

      const adapter = crearAdaptadorEscaner({ camera, ocrEngine });
      let resultadoRecibido = null;

      adapter.iniciar((res) => {
        log.push('onResultado');
        resultadoRecibido = res;
      });

      if (faseObjetivo === 'solicitando-permiso') {
        void adapter.activarCamara();
      } else if (faseObjetivo === 'error') {
        await adapter.activarCamara();
      } else if (faseObjetivo === 'escaneando') {
        await adapter.activarCamara();
      } else if (faseObjetivo === 'requiere-confirmacion') {
        await adapter.activarCamara();
        await adapter.procesarCuadro(CUADRO_DUMMY);
      }

      assert.equal(adapter.obtenerEstado().fase, faseObjetivo);

      const resFallback = adapter.activarFallbackManual();
      if (resolverPermiso) {
        resolverPermiso({ ok: true });
      }

      assert.equal(resFallback.ok, true);
      assert.ok(resultadoRecibido);
      assert.equal(resultadoRecibido.origen, 'scanner-fallback');
      assert.equal(resultadoRecibido.completa, false);
      assert.ok(resultadoRecibido.cartas.length <= 2);

      if (faseObjetivo === 'requiere-confirmacion') {
        assert.deepEqual(resultadoRecibido.cartas, [
          { numero: 1, palo: 'espada' },
          { numero: 7, palo: 'oro' },
        ]);
      } else {
        assert.deepEqual(resultadoRecibido.cartas, []);
      }

      // Orden síncrono estricto: camera.detener ANTES de onResultado
      const idxDetener = log.lastIndexOf('camera.detener');
      const idxEmit = log.lastIndexOf('onResultado');
      assert.ok(idxDetener !== -1 && idxEmit !== -1 && idxDetener < idxEmit);
      assert.equal(adapter.obtenerEstado().fase, 'liberado');
      assert.equal(adapter.obtenerEstado().camaraActiva, false);
    }
  });

  it('detener() en cancelación o unmount libera cámara de forma síncrona y limpia callback', async () => {
    const camera = crearCameraStub();
    const ocrEngine = crearOcrStub({ lecturas: [] });
    const adapter = crearAdaptadorEscaner({ camera, ocrEngine });

    let llamadas = 0;
    adapter.iniciar(() => {
      llamadas += 1;
    });
    await adapter.activarCamara();
    assert.equal(adapter.obtenerEstado().camaraActiva, true);

    adapter.detener();
    assert.equal(camera.detenerCalls, 1);
    assert.equal(adapter.obtenerEstado().fase, 'liberado');
    assert.equal(adapter.obtenerEstado().camaraActiva, false);

    // Ya no emite al callback previo
    adapter.activarFallbackManual();
    assert.equal(llamadas, 0);
  });
});
