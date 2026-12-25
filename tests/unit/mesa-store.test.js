import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { crearMesaStore } from '../../src/adapters/mesa-store.js';
import {
  CLAVE_MANO,
  CLAVE_ANOTADOR,
  crearAdaptadorPersistencia,
} from '../../src/adapters/session-storage-adapter.js';

function crearMemoryStorage() {
  const map = new Map();
  let setCalls = 0;
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      setCalls += 1;
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
    get setCalls() {
      return setCalls;
    },
    _map: map,
  };
}

function crearAudioSpy() {
  /** @type {{ evento: string, silenciado: boolean }[]} */
  const eventos = [];
  let detenciones = 0;
  return {
    reproducir(evento, silenciado) {
      eventos.push({ evento, silenciado });
      return !silenciado;
    },
    detenerTodo() {
      detenciones += 1;
    },
    eventos,
    get detenciones() {
      return detenciones;
    },
  };
}

describe('mesa-store.js — Flujo de selector manual y evaluación (US1)', () => {
  it('gestiona selección 0/3..3/3, deselección por toggle y rechaza 4ta carta con aviso claro', () => {
    const storage = crearMemoryStorage();
    const store = crearMesaStore({ storage, audio: crearAudioSpy() });

    assert.equal(store.obtenerEstado().seleccionEnCurso.length, 0);
    assert.equal(Object.isFrozen(store.obtenerEstado()), true);

    assert.equal(store.alternarCartaSeleccion(7, 'oro').accion, 'agregada');
    assert.equal(store.alternarCartaSeleccion(5, 'oro').accion, 'agregada');
    assert.equal(store.obtenerEstado().seleccionEnCurso.length, 2);

    // Toggle sobre carta ya elegida la quita sin duplicar
    assert.equal(store.alternarCartaSeleccion(5, 'oro').accion, 'removida');
    assert.equal(store.obtenerEstado().seleccionEnCurso.length, 1);

    store.alternarCartaSeleccion(5, 'oro');
    store.alternarCartaSeleccion(1, 'espada');
    assert.equal(store.obtenerEstado().seleccionEnCurso.length, 3);

    // 4ta carta rechazada con aviso explícito
    const cuartoIntento = store.alternarCartaSeleccion(4, 'copa');
    assert.equal(cuartoIntento.ok, false);
    assert.equal(cuartoIntento.motivo, 'mano-completa');
    assert.equal(store.obtenerEstado().seleccionEnCurso.length, 3);
    assert.equal(store.obtenerEstado().aviso?.texto, 'Ya elegiste 3 cartas');
  });

  it('confirma mano válida, persiste en storage, inspecciona carta sin recomputar y limpia correctamente', () => {
    const storage = crearMemoryStorage();
    const store = crearMesaStore({ storage, audio: crearAudioSpy() });

    // Confirmar con menos de 3 cartas mantiene vista selector
    const invalida = store.confirmarMano();
    assert.equal(invalida.ok, false);
    assert.equal(store.obtenerEstado().vistaActiva, 'selector');

    store.alternarCartaSeleccion(7, 'oro');
    store.alternarCartaSeleccion(5, 'oro');
    store.alternarCartaSeleccion(1, 'espada');

    const res = store.confirmarMano();
    assert.equal(res.ok, true);

    const estadoTrasConfirmar = store.obtenerEstado();
    assert.equal(estadoTrasConfirmar.vistaActiva, 'evaluacion');
    assert.equal(estadoTrasConfirmar.evaluacion?.envido.puntos, 32);
    assert.equal(estadoTrasConfirmar.cartaInspeccionadaId, '7-oro');
    assert.equal(storage._map.has(CLAVE_MANO), true);

    // Inspeccionar otra carta no recomputa evaluacion (misma referencia)
    const refEvaluacion = estadoTrasConfirmar.evaluacion;
    assert.equal(store.inspeccionarCarta('1-espada'), true);
    assert.equal(store.obtenerEstado().cartaInspeccionadaId, '1-espada');
    assert.strictEqual(store.obtenerEstado().evaluacion, refEvaluacion);

    // Limpiar mano borra estado y storage
    store.limpiarMano();
    assert.equal(store.obtenerEstado().seleccionEnCurso.length, 0);
    assert.equal(store.obtenerEstado().manoConfirmada, null);
    assert.equal(store.obtenerEstado().evaluacion, null);
    assert.equal(storage._map.has(CLAVE_MANO), false);
  });

  it('permite navegar de forma segura a evaluacion sin mano cargada y rehidrata desde storage válido', () => {
    const storage = crearMemoryStorage();
    const store = crearMesaStore({ storage, audio: crearAudioSpy() });

    assert.equal(store.navegarA('evaluacion'), true);
    assert.equal(store.obtenerEstado().vistaActiva, 'evaluacion');
    assert.equal(store.obtenerEstado().manoConfirmada, null);

    // Confirmar y crear un nuevo store sobre el mismo storage para verificar rehidratación
    store.confirmarMano([
      { numero: 1, palo: 'espada' },
      { numero: 1, palo: 'basto' },
      { numero: 4, palo: 'oro' },
    ]);

    const storeRehidratado = crearMesaStore({ storage, audio: crearAudioSpy() });
    assert.equal(storeRehidratado.obtenerEstado().manoConfirmada?.length, 3);
    assert.equal(storeRehidratado.obtenerEstado().cartaInspeccionadaId, '1-espada');
  });
});

describe('mesa-store.js — Anotador 0–30, transición 15↔16, no-ops y deshacer (US2)', () => {
  it('maneja suma, resta, transición malas↔buenas y deshacer paso a paso', () => {
    const storage = crearMemoryStorage();
    const audio = crearAudioSpy();
    const store = crearMesaStore({ storage, audio });

    // No-op en 0: no muta historial, no persiste ni dispara audio
    assert.equal(store.restarAnotador('nosotros'), false);
    assert.equal(store.obtenerEstado().anotador.equipos.nosotros.puntos, 0);
    assert.equal(store.obtenerEstado().anotador.historial.length, 0);
    assert.equal(storage.setCalls, 0);
    assert.equal(audio.eventos.length, 0);

    // No-op en deshacer con historial vacío
    assert.equal(store.deshacerAnotador(), false);
    assert.equal(audio.eventos.length, 0);

    // Subir a 15 (malas) y cruzar a 16 (buenas)
    assert.equal(store.sumarAnotador('nosotros', 15), true);
    assert.equal(store.obtenerEstado().anotador.equipos.nosotros.zona, 'malas');

    assert.equal(store.sumarAnotador('nosotros', 1), true);
    assert.equal(store.obtenerEstado().anotador.equipos.nosotros.puntos, 16);
    assert.equal(store.obtenerEstado().anotador.equipos.nosotros.zona, 'buenas');

    // Deshacer vuelve de 16 (buenas) a 15 (malas)
    assert.equal(store.deshacerAnotador(), true);
    assert.equal(store.obtenerEstado().anotador.equipos.nosotros.puntos, 15);
    assert.equal(store.obtenerEstado().anotador.equipos.nosotros.zona, 'malas');
    assert.equal(audio.eventos.at(-1)?.evento, 'deshacer');
  });

  it('hace no-op silencioso en 30, reinicia limpio y respeta alternarSilencioAudio', () => {
    const storage = crearMemoryStorage();
    const audio = crearAudioSpy();
    const store = crearMesaStore({
      persistencia: crearAdaptadorPersistencia(storage),
      audio,
    });

    assert.equal(store.sumarAnotador('ellos', 30), true);
    assert.equal(store.obtenerEstado().anotador.ganador, 'ellos');
    assert.equal(storage._map.has(CLAVE_ANOTADOR), true);

    const llamadasStorageAntes = storage.setCalls;
    const eventosAudioAntes = audio.eventos.length;

    // Sumar en 30 es no-op silencioso
    assert.equal(store.sumarAnotador('ellos', 1), false);
    assert.equal(store.obtenerEstado().anotador.equipos.ellos.puntos, 30);
    assert.equal(storage.setCalls, llamadasStorageAntes);
    assert.equal(audio.eventos.length, eventosAudioAntes);

    // Silenciar audio detiene reproducción y pasa silenciado = true
    assert.equal(store.alternarSilencioAudio(), true);
    assert.equal(audio.detenciones, 1);

    assert.equal(store.reiniciarAnotador(), true);
    assert.equal(store.obtenerEstado().anotador.equipos.nosotros.puntos, 0);
    assert.equal(store.obtenerEstado().anotador.equipos.ellos.puntos, 0);
    assert.equal(store.obtenerEstado().anotador.ganador, null);
    assert.equal(store.obtenerEstado().anotador.puedeDeshacer, false);
    assert.equal(audio.eventos.at(-1)?.silenciado, true);
  });
});
