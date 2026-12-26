/**
 * @module ui/app
 * Punto de montaje reversible mountMesaApp(root, opciones).
 * Funciona hoy como SPA estática cero-dependencias y puede montarse como isla única en Astro.
 */

import { crearMesaStore, VISTAS_MESA } from '../adapters/mesa-store.js';
import { crearControladorAudio } from '../adapters/audio-controller.js';
import { crearAdaptadorManoManual } from '../adapters/manual-hand-adapter.js';
import { crearAdaptadorEscaner } from '../adapters/scanner-hand-adapter.js';
import { sanitizarAvisoUI } from '../adapters/presentation-formatter.js';
import { crearElemento, reemplazarContenido } from './dom.js';
import { renderInicioView } from './views/inicio-view.js';
import { renderSelectorView } from './views/selector-view.js';
import { renderEvaluacionView } from './views/evaluacion-view.js';
import { renderAnotadorView } from './views/anotador-view.js';
import { renderEscanerView } from './views/escaner-view.js';

/**
 * Feature flag de escáner de cámara en UI.
 * Apagado por defecto: solo queda activa la entrada manual hacia HandInputAdapter -> MesaStore.aplicarEntradaMano.
 */
export const ENABLE_SCANNER = false;

/**
 * Interpreta un hash de URL (#inicio, #selector, #evaluacion, #anotador, #escaner) en una vista válida o null.
 * @param {string | undefined} hash
 * @returns {'inicio' | 'selector' | 'evaluacion' | 'anotador' | 'escaner' | null}
 */
function parsearVistaDesdeHash(hash) {
  if (typeof hash !== 'string') {
    return null;
  }
  const limpio = hash.replace(/^#/, '').trim().toLowerCase();
  if (limpio === 'inicio' || limpio === 'escaner') {
    return limpio;
  }
  return VISTAS_MESA.includes(/** @type {any} */ (limpio))
    ? /** @type {'selector' | 'evaluacion' | 'anotador'} */ (limpio)
    : null;
}

/**
 * Monta la aplicación completa de mesa de POVtruco dentro del contenedor root.
 * @param {HTMLElement} root
 * @param {{
 *   storage?: Storage | { getItem: Function, setItem: Function, removeItem?: Function } | null,
 *   audioFactory?: (src: string) => any,
 *   manualAdapter?: ReturnType<typeof crearAdaptadorManoManual>,
 *   scannerAdapter?: ReturnType<typeof crearAdaptadorEscaner>,
 *   enableScanner?: boolean,
 *   vistaInicial?: 'inicio' | 'selector' | 'evaluacion' | 'anotador' | 'escaner'
 * }} [opciones]
 */
export function mountMesaApp(root, opciones = {}) {
  if (!root) {
    throw new Error('Se requiere un elemento contenedor root para montar POVtruco.');
  }

  const scannerHabilitado = opciones.enableScanner ?? ENABLE_SCANNER;

  const vistaDesdeHash =
    typeof globalThis.location !== 'undefined'
      ? parsearVistaDesdeHash(globalThis.location.hash)
      : null;

  const vistaSolicitadaCruda = opciones.vistaInicial ?? vistaDesdeHash ?? 'inicio';
  const vistaSolicitada =
    !scannerHabilitado && vistaSolicitadaCruda === 'escaner'
      ? 'selector'
      : vistaSolicitadaCruda;
  let mostrarPortada = vistaSolicitada === 'inicio';
  let mostrarEscaner = scannerHabilitado && vistaSolicitada === 'escaner';

  const vistaStoreInicial =
    vistaSolicitada === 'inicio' || vistaSolicitada === 'escaner'
      ? 'selector'
      : vistaSolicitada;

  const audio = crearControladorAudio(
    opciones.audioFactory ? { crearAudio: opciones.audioFactory } : undefined
  );

  const manualAdapter = opciones.manualAdapter ?? crearAdaptadorManoManual();
  const scannerAdapter = scannerHabilitado
    ? (opciones.scannerAdapter ?? crearAdaptadorEscaner())
    : null;

  const store = crearMesaStore({
    storage: opciones.storage,
    audio,
    vistaInicial: vistaStoreInicial,
  });

  manualAdapter.iniciar((res) => {
    store.aplicarEntradaMano(res);
  });

  /** @type {'ninguno' | 'mata' | 'envido' | 'senas'} */
  let panelEvaluacionActivo = 'ninguno';
  /** @type {string | null} */
  let ultimaManoEvaluadaClave = null;

  const avisoContenedor = crearElemento('div', {
    clase: 'aviso-region',
    atributos: { role: 'status', 'aria-live': 'polite' },
  });

  const vistaContenedor = crearElemento('div', {
    clase: 'vista-contenedor',
  });

  const shell = crearElemento('div', { clase: 'mesa-shell' }, [
    avisoContenedor,
    vistaContenedor,
  ]);

  reemplazarContenido(root, shell);

  function sincronizarHash(vista) {
    if (typeof globalThis.location === 'undefined') {
      return;
    }
    const esperado = `#${vista}`;
    if (globalThis.location.hash !== esperado) {
      if (typeof globalThis.history?.replaceState === 'function') {
        try {
          globalThis.history.replaceState(null, '', esperado);
          return;
        } catch {
          // Fallback a location.hash
        }
      }
      globalThis.location.hash = esperado;
    }
  }

  function cerrarEscanerSiActivo() {
    if (mostrarEscaner) {
      mostrarEscaner = false;
      scannerAdapter?.detener();
    }
  }

  function abrirEscaner() {
    if (!scannerHabilitado || !scannerAdapter) {
      return;
    }
    mostrarPortada = false;
    mostrarEscaner = true;
    panelEvaluacionActivo = 'ninguno';
    scannerAdapter.iniciar((res) => {
      mostrarEscaner = false;
      store.aplicarEntradaMano(res);
    });
    renderizar(store.obtenerEstado());
  }

  function confirmarManoManual() {
    manualAdapter.precargarParcial(store.obtenerEstado().seleccionEnCurso);
    const resultado = manualAdapter.confirmar();
    if (!resultado.ok) {
      store.confirmarMano();
    }
  }

  function irAInicio() {
    cerrarEscanerSiActivo();
    mostrarPortada = true;
    panelEvaluacionActivo = 'ninguno';
    renderizar(store.obtenerEstado());
  }

  function irAVista(vista) {
    cerrarEscanerSiActivo();
    mostrarPortada = false;
    if (vista === 'evaluacion') {
      panelEvaluacionActivo = 'ninguno';
    }
    if (store.obtenerEstado().vistaActiva === vista) {
      renderizar(store.obtenerEstado());
    } else {
      store.navegarA(vista);
    }
  }

  function cambiarPanelEvaluacion(nuevoPanel) {
    panelEvaluacionActivo = nuevoPanel;
    renderizar(store.obtenerEstado());
  }

  function renderizar(estado) {
    const claveMano = estado.manoConfirmada
      ? estado.manoConfirmada.map((c) => c.id).join('|')
      : null;
    if (claveMano !== ultimaManoEvaluadaClave) {
      ultimaManoEvaluadaClave = claveMano;
      panelEvaluacionActivo = 'ninguno';
    }

    const pantallaActiva = mostrarPortada
      ? 'inicio'
      : mostrarEscaner
        ? 'escaner'
        : estado.vistaActiva;
    shell.className = `mesa-shell tema-${pantallaActiva}`;

    if (typeof globalThis.document !== 'undefined' && globalThis.document.body) {
      globalThis.document.body.className = `body-${pantallaActiva}`;
    }

    if (!mostrarPortada && !mostrarEscaner && estado.aviso) {
      reemplazarContenido(
        avisoContenedor,
        crearElemento('p', {
          clase: `aviso aviso-${estado.aviso.tipo}`,
          texto: sanitizarAvisoUI(estado.aviso.texto),
        })
      );
    } else {
      reemplazarContenido(avisoContenedor, []);
    }

    let nodoVista;
    if (mostrarPortada) {
      nodoVista = renderInicioView({
        onComenzar: () => irAVista('selector'),
        onAnotador: () => irAVista('anotador'),
        onAbrirEscaner: scannerHabilitado ? abrirEscaner : undefined,
      });
    } else if (mostrarEscaner && scannerHabilitado && scannerAdapter) {
      nodoVista = renderEscanerView(scannerAdapter, scannerAdapter.obtenerEstado(), {
        onIrAInicio: irAInicio,
        onFallbackManual: (resultado) => {
          if (mostrarEscaner) {
            mostrarEscaner = false;
            store.aplicarEntradaMano(
              resultado ?? { origen: 'scanner-fallback', cartas: [], completa: false }
            );
          }
        },
      });
    } else if (estado.vistaActiva === 'evaluacion') {
      nodoVista = renderEvaluacionView(store, estado, {
        panelActivo: panelEvaluacionActivo,
        onCambiarPanel: cambiarPanelEvaluacion,
        onIrAInicio: irAInicio,
      });
    } else if (estado.vistaActiva === 'anotador') {
      nodoVista = renderAnotadorView(store, estado, {
        onIrAInicio: irAInicio,
        onIrASelector: () => irAVista('selector'),
      });
    } else {
      nodoVista = renderSelectorView(store, estado, {
        onIrAInicio: irAInicio,
        onConfirmarMano: confirmarManoManual,
        onAbrirEscaner: scannerHabilitado ? abrirEscaner : undefined,
      });
    }

    reemplazarContenido(vistaContenedor, nodoVista);
    sincronizarHash(pantallaActiva);
  }

  const onHashChange = () => {
    const vistaHash = parsearVistaDesdeHash(globalThis.location?.hash);
    if (!vistaHash) {
      return;
    }
    if (vistaHash === 'inicio') {
      irAInicio();
    } else if (vistaHash === 'escaner') {
      if (scannerHabilitado) {
        abrirEscaner();
      } else {
        irAVista('selector');
      }
    } else {
      irAVista(vistaHash);
    }
  };

  const onPageHide = () => {
    if (mostrarEscaner) {
      scannerAdapter?.detener();
    }
  };

  const onVisibilityChange = () => {
    if (mostrarEscaner && globalThis.document?.hidden === true) {
      scannerAdapter?.detener();
    }
  };

  if (typeof globalThis.addEventListener === 'function') {
    globalThis.addEventListener('hashchange', onHashChange);
    globalThis.addEventListener('pagehide', onPageHide);
  }
  if (typeof globalThis.document?.addEventListener === 'function') {
    globalThis.document.addEventListener('visibilitychange', onVisibilityChange);
  }

  const cancelarSuscripcion = store.suscribir(renderizar);
  const cancelarSuscripcionEscaner =
    scannerAdapter && typeof scannerAdapter.suscribir === 'function'
      ? scannerAdapter.suscribir(() => {
          if (mostrarEscaner) {
            renderizar(store.obtenerEstado());
          }
        })
      : () => {};

  if (mostrarEscaner && scannerAdapter) {
    scannerAdapter.iniciar((res) => {
      mostrarEscaner = false;
      store.aplicarEntradaMano(res);
    });
  }

  renderizar(store.obtenerEstado());

  function destruir() {
    cancelarSuscripcion();
    cancelarSuscripcionEscaner();
    manualAdapter.detener();
    scannerAdapter?.detener();
    audio.detenerTodo();
    if (typeof globalThis.removeEventListener === 'function') {
      globalThis.removeEventListener('hashchange', onHashChange);
      globalThis.removeEventListener('pagehide', onPageHide);
    }
    if (typeof globalThis.document?.removeEventListener === 'function') {
      globalThis.document.removeEventListener('visibilitychange', onVisibilityChange);
    }
    reemplazarContenido(root, []);
  }

  return Object.freeze({
    destruir,
    store,
    manualAdapter,
    scannerAdapter,
  });
}
