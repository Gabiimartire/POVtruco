import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { crearAdaptadorManoManual } from '../../src/adapters/manual-hand-adapter.js';
import { crearAdaptadorEscaner } from '../../src/adapters/scanner-hand-adapter.js';
import { crearMesaStore } from '../../src/adapters/mesa-store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');

const CUADRO_DUMMY = Object.freeze({
  width: 4,
  height: 4,
  data: new Uint8ClampedArray(64),
});

function crearCameraMock() {
  let activa = false;
  let detenerCalls = 0;
  return {
    get detenerCalls() {
      return detenerCalls;
    },
    estaDisponible: () => true,
    estaActiva: () => activa,
    async iniciar() {
      activa = true;
      return { ok: true };
    },
    detener() {
      detenerCalls += 1;
      activa = false;
    },
    vincularVideo() {},
    capturarCuadro: () => CUADRO_DUMMY,
  };
}

describe('Contrato ScannerHandAdapter ↔ HandInputAdapter ↔ MesaStore.aplicarEntradaMano', () => {
  it('cumple HandInputAdapter y produce evaluación bit-a-bit idéntica al selector manual', async () => {
    const storeManual = crearMesaStore({ storage: null });
    const storeScanner = crearMesaStore({ storage: null });

    const manualAdapter = crearAdaptadorManoManual();
    manualAdapter.iniciar((res) => storeManual.aplicarEntradaMano(res));
    manualAdapter.alternarCarta(7, 'oro');
    manualAdapter.alternarCarta(5, 'oro');
    manualAdapter.alternarCarta(1, 'espada');
    manualAdapter.confirmar();

    const camera = crearCameraMock();
    const scannerAdapter = crearAdaptadorEscaner({
      camera,
      ocrEngine: {
        nombre: 'mock-ocr',
        esLocal: true,
        disponible: () => true,
        async reconocerCuadro() {
          return {
            lecturas: [
              { numero: 7, palo: 'oro', confianza: 0.97 },
              { numero: 5, palo: 'oro', confianza: 0.94 },
              { numero: 1, palo: 'espada', confianza: 0.99 },
            ],
          };
        },
      },
    });

    assert.equal(scannerAdapter.tipo, 'scanner');
    assert.equal(scannerAdapter.disponible(), true);

    scannerAdapter.iniciar((res) => storeScanner.aplicarEntradaMano(res));
    await scannerAdapter.activarCamara();
    await scannerAdapter.procesarCuadro(CUADRO_DUMMY);

    // No avanza a evaluación antes de confirmar explícitamente
    assert.equal(storeScanner.obtenerEstado().vistaActiva, 'selector');
    assert.equal(storeScanner.obtenerEstado().evaluacion, null);

    const confirmacion = scannerAdapter.confirmarLectura();
    assert.equal(confirmacion.ok, true);
    assert.equal(camera.detenerCalls, 1);
    assert.equal(storeScanner.obtenerEstado().vistaActiva, 'evaluacion');
    assert.deepEqual(
      storeScanner.obtenerEstado().evaluacion,
      storeManual.obtenerEstado().evaluacion
    );
  });

  it('bloquea avance automático ante cartas inválidas, duplicados o baja confianza sin contaminar MesaStore', async () => {
    const store = crearMesaStore({ storage: null });
    const camera = crearCameraMock();

    const scannerAdapter = crearAdaptadorEscaner({
      camera,
      ocrEngine: {
        nombre: 'mock-ocr',
        esLocal: true,
        disponible: () => true,
        async reconocerCuadro() {
          return {
            lecturas: [
              { numero: 8, palo: 'oro', confianza: 0.99 }, // inválida
              { numero: 9, palo: 'copa', confianza: 0.99 }, // inválida
              { numero: 1, palo: 'espada', confianza: 0.8 }, // baja confianza
              { numero: 1, palo: 'espada', confianza: 0.9 }, // duplicada
            ],
          };
        },
      },
    });

    scannerAdapter.iniciar((res) => store.aplicarEntradaMano(res));
    await scannerAdapter.activarCamara();
    const estado = await scannerAdapter.procesarCuadro(CUADRO_DUMMY);

    assert.equal(estado.requiereConfirmacionExplicita, true);
    assert.equal(estado.esCapturaParcial, true);
    assert.equal(estado.descartadasInvalidas, 2);
    assert.equal(estado.duplicadosColapsados, 1);
    assert.equal(scannerAdapter.confirmarLectura().ok, false);
    assert.equal(store.obtenerEstado().vistaActiva, 'selector');
    assert.equal(store.obtenerEstado().manoConfirmada, null);

    scannerAdapter.detener();
    assert.equal(camera.detenerCalls, 1);
  });

  it('activarFallbackManual() libera cámara y precarga 0..2 cartas válidas únicas en MesaStore.seleccionEnCurso', async () => {
    const store = crearMesaStore({ storage: null, vistaInicial: 'anotador' });
    const camera = crearCameraMock();

    const scannerAdapter = crearAdaptadorEscaner({
      camera,
      ocrEngine: {
        nombre: 'mock-ocr',
        esLocal: true,
        disponible: () => true,
        async reconocerCuadro() {
          return {
            lecturas: [
              { numero: 1, palo: 'espada', confianza: 0.91 },
              { numero: 7, palo: 'oro', confianza: 0.89 },
              { numero: 8, palo: 'basto', confianza: 0.99 }, // inválida
            ],
          };
        },
      },
    });

    scannerAdapter.iniciar((res) => store.aplicarEntradaMano(res));
    await scannerAdapter.activarCamara();
    await scannerAdapter.procesarCuadro(CUADRO_DUMMY);

    const res = scannerAdapter.activarFallbackManual();
    assert.equal(res.ok, true);
    assert.equal(camera.detenerCalls, 1);
    assert.equal(scannerAdapter.obtenerEstado().fase, 'liberado');
    assert.equal(store.obtenerEstado().vistaActiva, 'selector');
    assert.deepEqual(
      store.obtenerEstado().seleccionEnCurso.map((c) => c.id),
      ['1-espada', '7-oro']
    );

    // El jugador completa la 3.ª carta manualmente y evalúa
    store.alternarCartaSeleccion(5, 'oro');
    const confirmada = store.confirmarMano();
    assert.equal(confirmada.ok, true);
    assert.equal(store.obtenerEstado().vistaActiva, 'evaluacion');
    assert.equal(store.obtenerEstado().evaluacion?.envido.puntos, 32);
  });

  it('garantiza privacidad local (0 primitivas de red en adaptadores), 0 CDNs en app/index.html y 0 deps en package.json', async () => {
    const archivosAdaptador = [
      'src/adapters/camera-controller.js',
      'src/adapters/local-ocr-engine.js',
      'src/adapters/scanner-normalizer.js',
      'src/adapters/scanner-hand-adapter.js',
    ];

    const patronRed = /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon)\b/;

    for (const relPath of archivosAdaptador) {
      const codigo = await fs.readFile(path.join(REPO_ROOT, relPath), 'utf8');
      assert.equal(
        patronRed.test(codigo),
        false,
        `Primitiva de red prohibida detectada en ${relPath}`
      );
    }

    const indexHtml = await fs.readFile(path.join(REPO_ROOT, 'app/index.html'), 'utf8');
    assert.equal(/https?:\/\//i.test(indexHtml), false, 'CDN externo detectado en app/index.html');

    const pkg = JSON.parse(await fs.readFile(path.join(REPO_ROOT, 'package.json'), 'utf8'));
    assert.equal(Object.keys(pkg.dependencies ?? {}).length, 0);
    assert.equal(Object.keys(pkg.devDependencies ?? {}).length, 0);
  });
});
