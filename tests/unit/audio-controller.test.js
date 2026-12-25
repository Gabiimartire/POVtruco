import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  RUTAS_SONIDO,
  crearControladorAudio,
} from '../../src/adapters/audio-controller.js';

describe('audio-controller.js — Reproducción defensiva sin superposición', () => {
  it('mapea los 4 eventos del anotador a los archivos locales de app/sounds/', () => {
    assert.match(RUTAS_SONIDO.sumar, /app\/sounds\/sumarfosforo\.mp3$/);
    assert.match(RUTAS_SONIDO.restar, /app\/sounds\/quitarfosforo\.mp3$/);
    assert.match(RUTAS_SONIDO.deshacer, /app\/sounds\/bajar\.wav$/);
    assert.match(RUTAS_SONIDO.reiniciar, /app\/sounds\/reset\.wav$/);
  });

  it('detiene y reinicia currentTime = 0 ante disparos consecutivos para evitar superposición', () => {
    const creados = new Map();
    const controlador = crearControladorAudio({
      crearAudio(src) {
        const instancia = {
          src,
          currentTime: 3.5,
          playCount: 0,
          pauseCount: 0,
          play() {
            this.playCount += 1;
            this.currentTime = 1.2;
            return Promise.resolve();
          },
          pause() {
            this.pauseCount += 1;
          },
        };
        creados.set(src, instancia);
        return instancia;
      },
    });

    assert.equal(controlador.reproducir('sumar', false), true);
    const audioSumar = creados.get(RUTAS_SONIDO.sumar);
    assert.equal(audioSumar.playCount, 1);

    // Segundo disparo consecutivo sobre otro evento detiene y reinicia el anterior
    assert.equal(controlador.reproducir('restar', false), true);
    assert.equal(audioSumar.pauseCount, 1);
    assert.equal(audioSumar.currentTime, 0);

    const audioRestar = creados.get(RUTAS_SONIDO.restar);
    assert.equal(audioRestar.playCount, 1);

    controlador.detenerTodo();
    assert.equal(audioRestar.pauseCount, 1);
    assert.equal(audioRestar.currentTime, 0);
  });

  it('absorbe promesas rechazadas en .play() sin lanzar errores no controlados', async () => {
    const controlador = crearControladorAudio({
      crearAudio() {
        return {
          currentTime: 0,
          play() {
            return Promise.reject(new Error('Autoplay bloqueado por el navegador'));
          },
          pause() {},
        };
      },
    });

    assert.doesNotThrow(() => {
      assert.equal(controlador.reproducir('deshacer', false), true);
    });

    // Esperar microtask para confirmar que no hay unhandledRejection
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

  it('mantiene silencio absoluto cuando silenciado === true y rechaza eventos desconocidos', () => {
    let invocaciones = 0;
    const controlador = crearControladorAudio({
      crearAudio() {
        invocaciones += 1;
        return { currentTime: 0, play() {}, pause() {} };
      },
    });

    assert.equal(controlador.reproducir('sumar', true), false);
    assert.equal(controlador.reproducir(/** @type {any} */ ('inexistente'), false), false);
    assert.equal(invocaciones, 0);
  });
});
