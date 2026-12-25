/**
 * @module ui/app
 * Punto de montaje reversible mountMesaApp(root, opciones).
 * Funciona hoy como SPA estática cero-dependencias y puede montarse como isla única en Astro.
 */

import { crearMesaStore, VISTAS_MESA } from '../adapters/mesa-store.js';
import { crearControladorAudio } from '../adapters/audio-controller.js';
import { sanitizarAvisoUI } from '../adapters/presentation-formatter.js';
import { crearElemento, reemplazarContenido } from './dom.js';
import { renderInicioView } from './views/inicio-view.js';
import { renderSelectorView } from './views/selector-view.js';
import { renderEvaluacionView } from './views/evaluacion-view.js';
import { renderAnotadorView } from './views/anotador-view.js';

/**
 * Interpreta un hash de URL (#inicio, #selector, #evaluacion, #anotador) en una vista válida o null.
 * @param {string | undefined} hash
 * @returns {'inicio' | 'selector' | 'evaluacion' | 'anotador' | null}
 */
function parsearVistaDesdeHash(hash) {
  if (typeof hash !== 'string') {
    return null;
  }
  const limpio = hash.replace(/^#/, '').trim().toLowerCase();
  if (limpio === 'inicio') {
    return 'inicio';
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
 *   vistaInicial?: 'inicio' | 'selector' | 'evaluacion' | 'anotador'
 * }} [opciones]
 */
export function mountMesaApp(root, opciones = {}) {
  if (!root) {
    throw new Error('Se requiere un elemento contenedor root para montar POVtruco.');
  }

  const vistaDesdeHash =
    typeof globalThis.location !== 'undefined'
      ? parsearVistaDesdeHash(globalThis.location.hash)
      : null;

  const vistaSolicitada = opciones.vistaInicial ?? vistaDesdeHash ?? 'inicio';
  let mostrarPortada = vistaSolicitada === 'inicio';

  const vistaStoreInicial =
    vistaSolicitada === 'inicio' ? 'selector' : vistaSolicitada;

  const audio = crearControladorAudio(
    opciones.audioFactory ? { crearAudio: opciones.audioFactory } : undefined
  );

  const store = crearMesaStore({
    storage: opciones.storage,
    audio,
    vistaInicial: vistaStoreInicial,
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
      try {
        globalThis.history?.replaceState?.(null, '', esperado);
      } catch {
        globalThis.location.hash = esperado;
      }
    }
  }

  function irAInicio() {
    mostrarPortada = true;
    panelEvaluacionActivo = 'ninguno';
    renderizar(store.obtenerEstado());
  }

  function irAVista(vista) {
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

    const pantallaActiva = mostrarPortada ? 'inicio' : estado.vistaActiva;
    shell.className = `mesa-shell tema-${pantallaActiva}`;

    if (typeof globalThis.document !== 'undefined' && globalThis.document.body) {
      globalThis.document.body.className = `body-${pantallaActiva}`;
    }

    if (!mostrarPortada && estado.aviso) {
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
    } else {
      irAVista(vistaHash);
    }
  };

  if (typeof globalThis.addEventListener === 'function') {
    globalThis.addEventListener('hashchange', onHashChange);
  }

  const cancelarSuscripcion = store.suscribir(renderizar);
  renderizar(store.obtenerEstado());

  function destruir() {
    cancelarSuscripcion();
    audio.detenerTodo();
    if (typeof globalThis.removeEventListener === 'function') {
      globalThis.removeEventListener('hashchange', onHashChange);
    }
    reemplazarContenido(root, []);
  }

  return Object.freeze({
    destruir,
    store,
  });
}
