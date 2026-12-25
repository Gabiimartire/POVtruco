import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { crearControladorCamara } from '../../src/adapters/camera-controller.js';

function crearMockTrack(id = 'video-1') {
  const listeners = new Map();
  let stopped = 0;
  let readyState = 'live';

  return {
    id,
    kind: 'video',
    get readyState() {
      return readyState;
    },
    get stopCalls() {
      return stopped;
    },
    stop() {
      stopped += 1;
      readyState = 'ended';
    },
    addEventListener(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
    },
    removeEventListener(event, fn) {
      listeners.get(event)?.delete(fn);
    },
    emit(event) {
      if (event === 'ended') {
        readyState = 'ended';
      }
      for (const fn of listeners.get(event) ?? []) {
        fn();
      }
    },
  };
}

function crearMockStream(tracks = [crearMockTrack()]) {
  return {
    getTracks: () => tracks,
    tracks,
  };
}

describe('camera-controller.js — Ciclo de vida MediaStream y liberación síncrona', () => {
  it('detecta disponibilidad y nunca solicita getUserMedia hasta llamar iniciar()', async () => {
    const sinSoporte = crearControladorCamara({ mediaDevices: null });
    assert.equal(sinSoporte.estaDisponible(), false);
    assert.equal(sinSoporte.estaActiva(), false);

    const resSinSoporte = await sinSoporte.iniciar();
    assert.equal(resSinSoporte.ok, false);
    assert.equal(resSinSoporte.codigo, 'sin-soporte');

    let llamadas = 0;
    let ultimoConstraints = null;
    const stream = crearMockStream();

    const controller = crearControladorCamara({
      mediaDevices: {
        async getUserMedia(constraints) {
          llamadas += 1;
          ultimoConstraints = constraints;
          return stream;
        },
      },
    });

    assert.equal(controller.estaDisponible(), true);
    assert.equal(llamadas, 0);
    assert.equal(controller.estaActiva(), false);

    const inicio = await controller.iniciar();
    assert.equal(inicio.ok, true);
    assert.equal(llamadas, 1);
    assert.deepEqual(ultimoConstraints, {
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });
    assert.equal(controller.estaActiva(), true);

    controller.detener();
  });

  it('mapea NotAllowedError, NotFoundError, NotReadableError y errores desconocidos a códigos seguros', async () => {
    const casos = [
      ['NotAllowedError', 'permiso-denegado'],
      ['PermissionDeniedError', 'permiso-denegado'],
      ['NotFoundError', 'sin-camara'],
      ['NotReadableError', 'camara-ocupada'],
      ['UnknownHardwareError', 'error-hardware'],
    ];

    for (const [errorName, codigoEsperado] of casos) {
      const controller = crearControladorCamara({
        mediaDevices: {
          async getUserMedia() {
            const err = new Error('<script>alert(1)</script>');
            err.name = errorName;
            throw err;
          },
        },
      });

      const res = await controller.iniciar();
      assert.equal(res.ok, false);
      assert.equal(res.codigo, codigoEsperado);
      assert.doesNotMatch(res.mensaje, /[<>"'`]/);
      assert.equal(controller.estaActiva(), false);
    }
  });

  it('detener() libera todos los tracks de forma síncrona, limpia <video> y es idempotente', async () => {
    const track1 = crearMockTrack('v1');
    const track2 = crearMockTrack('v2');
    const stream = crearMockStream([track1, track2]);

    let pauseCalls = 0;
    const videoEl = {
      srcObject: null,
      pause() {
        pauseCalls += 1;
      },
    };

    const controller = crearControladorCamara({
      mediaDevices: {
        async getUserMedia() {
          return stream;
        },
      },
    });

    controller.vincularVideo(videoEl);
    const inicio = await controller.iniciar();
    assert.equal(inicio.ok, true);
    assert.strictEqual(videoEl.srcObject, stream);
    assert.equal(controller.estaActiva(), true);

    // Liberación síncrona
    controller.detener();
    assert.equal(track1.stopCalls, 1);
    assert.equal(track2.stopCalls, 1);
    assert.equal(videoEl.srcObject, null);
    assert.equal(pauseCalls, 1);
    assert.equal(controller.estaActiva(), false);

    // Idempotencia en llamadas repetidas
    controller.detener();
    controller.detener();
    assert.equal(track1.stopCalls, 1);
    assert.equal(track2.stopCalls, 1);
  });

  it('si detener() se invoca mientras getUserMedia está pendiente, detiene los tracks al resolverse', async () => {
    const track = crearMockTrack('v-pendiente');
    const stream = crearMockStream([track]);
    let resolver;

    const controller = crearControladorCamara({
      mediaDevices: {
        getUserMedia() {
          return new Promise((resolve) => {
            resolver = resolve;
          });
        },
      },
    });

    const promesaInicio = controller.iniciar();
    // El usuario cancela o pulsa fallback manual antes de que resuelva el permiso
    controller.detener();
    resolver(stream);

    const res = await promesaInicio;
    assert.equal(res.ok, false);
    assert.equal(track.stopCalls, 1);
    assert.equal(controller.estaActiva(), false);
  });

  it('libera la cámara automáticamente ante evento ended en un track durante la sesión', async () => {
    const track = crearMockTrack('v-live');
    const stream = crearMockStream([track]);
    let caidaNotificada = null;

    const controller = crearControladorCamara({
      mediaDevices: {
        async getUserMedia() {
          return stream;
        },
      },
      onTrackEnded(detalle) {
        caidaNotificada = detalle;
      },
    });

    const inicio = await controller.iniciar();
    assert.equal(inicio.ok, true);
    assert.equal(controller.estaActiva(), true);

    track.emit('ended');

    assert.equal(controller.estaActiva(), false);
    assert.equal(track.stopCalls, 1);
    assert.ok(caidaNotificada);
    assert.equal(caidaNotificada.codigo, 'error-hardware');
  });

  it('capturarCuadro devuelve CuadroCamara RGBA válido o null ante video inválido', () => {
    const width = 4;
    const height = 2;
    const rgba = new Uint8ClampedArray(width * height * 4).fill(200);

    const mockCanvas = {
      width: 0,
      height: 0,
      getContext(tipo) {
        assert.equal(tipo, '2d');
        return {
          drawImage() {},
          getImageData(x, y, w, h) {
            assert.equal(x, 0);
            assert.equal(y, 0);
            assert.equal(w, width);
            assert.equal(h, height);
            return { data: rgba };
          },
        };
      },
    };

    const controller = crearControladorCamara({
      mediaDevices: null,
      createCanvas: () => mockCanvas,
      now: () => 1700000000000,
    });

    assert.equal(controller.capturarCuadro(null), null);
    assert.equal(controller.capturarCuadro({ videoWidth: 0, videoHeight: 0 }), null);

    const cuadro = controller.capturarCuadro({ videoWidth: width, videoHeight: height });
    assert.ok(cuadro);
    assert.equal(cuadro.width, width);
    assert.equal(cuadro.height, height);
    assert.equal(cuadro.data.length, width * height * 4);
    assert.equal(cuadro.capturadoEn, 1700000000000);
    assert.equal(Object.isFrozen(cuadro), true);
  });
});
