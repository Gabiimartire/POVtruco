import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { crearAdaptadorManoManual } from '../../src/adapters/manual-hand-adapter.js';
import { crearAdaptadorEscaner } from '../../src/adapters/scanner-hand-adapter.js';
import { crearMesaStore } from '../../src/adapters/mesa-store.js';
import { mountMesaApp, ENABLE_SCANNER } from '../../src/ui/app.js';
import { renderEscanerView } from '../../src/ui/views/escaner-view.js';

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

  it('garantiza privacidad local (0 primitivas de red en adaptadores), 0 CDNs en app/index.html y BaseLayout.astro, y 0 runtime deps en package.json', async () => {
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

    const baseLayout = await fs.readFile(
      path.join(REPO_ROOT, 'src/layouts/BaseLayout.astro'),
      'utf8'
    );
    assert.equal(
      /https?:\/\//i.test(baseLayout),
      false,
      'CDN externo detectado en src/layouts/BaseLayout.astro'
    );

    const pkg = JSON.parse(await fs.readFile(path.join(REPO_ROOT, 'package.json'), 'utf8'));
    assert.equal(Object.keys(pkg.dependencies ?? {}).length, 0);
    const devDeps = Object.keys(pkg.devDependencies ?? {});
    for (const dep of devDeps) {
      assert.equal(dep, 'astro', `Dependencia de desarrollo inesperada: ${dep}`);
    }
  });

  it('escaner-view.js renderiza payloads XSS de textoCrudo/advertencia/errores como texto plano seguro sin innerHTML', async () => {
    function crearDocStub() {
      function crearNodo(tag) {
        const attrs = new Map();
        const listeners = new Map();
        const children = [];
        let textContentVal = '';
        return {
          tagName: tag.toUpperCase(),
          className: '',
          disabled: false,
          get textContent() {
            return textContentVal;
          },
          set textContent(v) {
            textContentVal = String(v);
          },
          setAttribute(k, v) {
            attrs.set(k, String(v));
          },
          getAttribute(k) {
            return attrs.has(k) ? attrs.get(k) : null;
          },
          addEventListener(type, fn) {
            listeners.set(type, fn);
          },
          appendChild(child) {
            children.push(child);
            return child;
          },
          replaceChildren(...nodes) {
            children.length = 0;
            children.push(...nodes);
          },
          get children() {
            return children;
          },
          _attrs: attrs,
          _listeners: listeners,
        };
      }
      return {
        createElement: crearNodo,
        createTextNode(text) {
          return { nodeType: 3, textContent: String(text) };
        },
      };
    }

    function recolectarTextosYAtributos(nodo, textos = [], attrs = []) {
      if (!nodo) return { textos, attrs };
      if (nodo.textContent) textos.push(nodo.textContent);
      if (nodo._attrs) {
        for (const [k, v] of nodo._attrs.entries()) {
          attrs.push([k, v]);
        }
      }
      for (const h of nodo.children ?? []) {
        recolectarTextosYAtributos(h, textos, attrs);
      }
      return { textos, attrs };
    }

    const doc = crearDocStub();
    const payload = '<img src=x onerror=alert(1)><script>alert(1)</script>';
    const scannerAdapter = crearAdaptadorEscaner({
      camera: crearCameraMock(),
      ocrEngine: {
        nombre: 'mock-xss',
        esLocal: true,
        disponible: () => true,
        async reconocerCuadro() {
          return {
            lecturas: [
              { numero: 1, palo: 'espada', confianza: 0.72, textoCrudo: payload },
            ],
            advertencia: payload,
          };
        },
      },
    });

    scannerAdapter.iniciar(() => {});
    const estado = await scannerAdapter.procesarCuadro(CUADRO_DUMMY);
    const arbol = renderEscanerView(scannerAdapter, estado, { doc });
    const { textos, attrs } = recolectarTextosYAtributos(arbol);

    for (const texto of textos) {
      assert.doesNotMatch(texto, /[<>"'`]/);
    }
    for (const [clave] of attrs) {
      assert.equal(clave.toLowerCase().startsWith('on'), false);
    }
  });

  it('mountMesaApp expone botón "Escanear mano", muestra errores claros de cámara, permite fallback en 1 toque y libera cámara al salir', async () => {
    function crearEntornoDomStub() {
      const globalListeners = new Map();
      const docListeners = new Map();

      function crearNodo(tag) {
        const attrs = new Map();
        const listeners = new Map();
        const children = [];
        let textContentVal = '';
        return {
          tagName: tag.toUpperCase(),
          className: '',
          disabled: false,
          get textContent() {
            return textContentVal;
          },
          set textContent(v) {
            textContentVal = String(v);
          },
          setAttribute(k, v) {
            attrs.set(k, String(v));
          },
          getAttribute(k) {
            return attrs.has(k) ? attrs.get(k) : null;
          },
          addEventListener(type, fn) {
            listeners.set(type, fn);
          },
          click() {
            const fn = listeners.get('click');
            if (fn) fn({ type: 'click', target: this });
          },
          appendChild(child) {
            children.push(child);
            return child;
          },
          replaceChildren(...nodes) {
            children.length = 0;
            children.push(...nodes);
          },
          get children() {
            return children;
          },
          _attrs: attrs,
          _listeners: listeners,
        };
      }

      const body = crearNodo('body');
      const doc = {
        body,
        hidden: false,
        createElement: crearNodo,
        createTextNode(text) {
          return { nodeType: 3, textContent: String(text) };
        },
        addEventListener(type, fn) {
          if (!docListeners.has(type)) docListeners.set(type, new Set());
          docListeners.get(type).add(fn);
        },
        removeEventListener(type, fn) {
          docListeners.get(type)?.delete(fn);
        },
        dispatchEvent(type) {
          for (const fn of docListeners.get(type) ?? []) fn({ type });
        },
      };

      const loc = { hash: '' };
      return { doc, loc, globalListeners };
    }

    function buscarNodo(raiz, predicado) {
      if (!raiz) return null;
      if (predicado(raiz)) return raiz;
      for (const hijo of raiz.children ?? []) {
        const hallado = buscarNodo(hijo, predicado);
        if (hallado) return hallado;
      }
      return null;
    }

    const prevDocument = globalThis.document;
    const prevLocation = globalThis.location;
    const prevAdd = globalThis.addEventListener;
    const prevRemove = globalThis.removeEventListener;

    const { doc, loc, globalListeners } = crearEntornoDomStub();
    globalThis.document = doc;
    globalThis.location = loc;
    globalThis.addEventListener = (type, fn) => {
      if (!globalListeners.has(type)) globalListeners.set(type, new Set());
      globalListeners.get(type).add(fn);
    };
    globalThis.removeEventListener = (type, fn) => {
      globalListeners.get(type)?.delete(fn);
    };

    try {
      // Caso 0: Por defecto (ENABLE_SCANNER === false) oculta el escáner en portada y selector
      assert.equal(ENABLE_SCANNER, false);
      const rootDefault = doc.createElement('div');
      const appDefault = mountMesaApp(rootDefault, {
        storage: null,
        vistaInicial: 'inicio',
      });
      assert.equal(appDefault.scannerAdapter, null);
      assert.equal(
        buscarNodo(rootDefault, (n) => n.tagName === 'BUTTON' && n.textContent === 'Escanear mano'),
        null,
        'Con ENABLE_SCANNER = false no debe mostrarse el botón en portada'
      );
      appDefault.destruir();

      const rootDefaultSelector = doc.createElement('div');
      const appDefaultSelector = mountMesaApp(rootDefaultSelector, {
        storage: null,
        vistaInicial: 'escaner',
      });
      assert.equal(loc.hash, '#selector', 'Con ENABLE_SCANNER = false #escaner redirige a #selector');
      assert.equal(
        buscarNodo(
          rootDefaultSelector,
          (n) => n.tagName === 'BUTTON' && n.textContent === 'Escanear mano'
        ),
        null,
        'Con ENABLE_SCANNER = false no debe mostrarse el botón en selector'
      );
      appDefaultSelector.destruir();

      // Caso 1: Con enableScanner: true, getUserMedia denegado (NotAllowedError) + fallback manual en 1 toque
      let detenerCount = 0;
      const scannerDenegado = crearAdaptadorEscaner({
        cameraDeps: {
          mediaDevices: {
            async getUserMedia() {
              const err = new Error('Denied');
              err.name = 'NotAllowedError';
              throw err;
            },
          },
        },
      });
      const origDetener = scannerDenegado.detener;
      const scannerWrapped = Object.freeze({
        ...scannerDenegado,
        detener() {
          detenerCount += 1;
          origDetener();
        },
      });

      const root = doc.createElement('div');
      const app = mountMesaApp(root, {
        storage: null,
        vistaInicial: 'selector',
        enableScanner: true,
        scannerAdapter: scannerWrapped,
      });

      const btnAbrir = buscarNodo(
        root,
        (n) => n.tagName === 'BUTTON' && n.textContent === 'Escanear mano'
      );
      assert.ok(btnAbrir, 'Debe existir un botón visible "Escanear mano" en selector');
      btnAbrir.click();

      assert.equal(loc.hash, '#escaner');
      const btnActivar = buscarNodo(root, (n) => n.getAttribute?.('id') === 'btn-activar-camara');
      assert.ok(btnActivar, 'Debe existir botón "Activar cámara"');

      await scannerWrapped.activarCamara();
      const msgEstado = buscarNodo(root, (n) => n.getAttribute?.('id') === 'escaner-mensaje-estado');
      assert.ok(msgEstado, 'Debe mostrarse la región de estado del escáner');
      const textoEstado = msgEstado.children[0]?.textContent ?? '';
      assert.match(textoEstado, /Permiso de cámara denegado/i);

      // Liberación síncrona ante visibilitychange (hidden: true) y pagehide
      doc.hidden = true;
      doc.dispatchEvent('visibilitychange');
      assert.ok(detenerCount >= 1);
      const countAntesPageHide = detenerCount;
      for (const fn of globalListeners.get('pagehide') ?? []) fn({ type: 'pagehide' });
      assert.equal(detenerCount, countAntesPageHide + 1);

      // Fallback manual en 1 toque vuelve al selector
      const btnFallback = buscarNodo(
        root,
        (n) => n.getAttribute?.('id') === 'btn-fallback-manual'
      );
      assert.ok(btnFallback, 'Botón "Elegir manualmente" debe ser visible en error');
      btnFallback.click();
      assert.equal(app.store.obtenerEstado().vistaActiva, 'selector');
      assert.equal(loc.hash, '#selector');

      app.destruir();

      // Caso 2: getUserMedia no disponible (mediaDevices: null)
      const scannerSinSoporte = crearAdaptadorEscaner({
        cameraDeps: { mediaDevices: null },
      });
      const root2 = doc.createElement('div');
      const app2 = mountMesaApp(root2, {
        storage: null,
        vistaInicial: 'inicio',
        enableScanner: true,
        scannerAdapter: scannerSinSoporte,
      });

      const btnInicioEscaner = buscarNodo(
        root2,
        (n) => n.tagName === 'BUTTON' && n.textContent === 'Escanear mano'
      );
      assert.ok(btnInicioEscaner, 'Debe existir botón visible "Escanear mano" en portada');
      btnInicioEscaner.click();

      const msgSinSoporte = buscarNodo(
        root2,
        (n) => n.getAttribute?.('id') === 'escaner-mensaje-estado'
      );
      assert.ok(msgSinSoporte);
      assert.match(
        msgSinSoporte.children[0]?.textContent ?? '',
        /no están disponibles|manual/i
      );

      const btnFallback2 = buscarNodo(
        root2,
        (n) => n.getAttribute?.('id') === 'btn-fallback-manual'
      );
      assert.ok(btnFallback2, 'Botón fallback manual visible cuando no hay cámara');
      btnFallback2.click();
      assert.equal(app2.store.obtenerEstado().vistaActiva, 'selector');

      app2.destruir();
    } finally {
      globalThis.document = prevDocument;
      globalThis.location = prevLocation;
      globalThis.addEventListener = prevAdd;
      globalThis.removeEventListener = prevRemove;
    }
  });
});
