/**
 * @module ui/app
 * Punto de montaje reversible mountMesaApp(root, opciones).
 * Funciona hoy como SPA estática cero-dependencias y puede montarse como isla única en Astro.
 */

import { crearMesaStore, VISTAS_MESA } from '../adapters/mesa-store.js';
import { crearControladorAudio } from '../adapters/audio-controller.js';
import { sanitizarAvisoUI } from '../adapters/presentation-formatter.js';
import { crearElemento, reemplazarContenido } from './dom.js';
import { renderSelectorView } from './views/selector-view.js';
import { renderEvaluacionView } from './views/evaluacion-view.js';
import { renderAnotadorView } from './views/anotador-view.js';

/** @type {Readonly<Record<'selector' | 'evaluacion' | 'anotador', string>>} */
const ETIQUETAS_VISTA = Object.freeze({
  selector: 'Selector',
  evaluacion: 'Evaluación',
  anotador: 'Anotador',
});

/**
 * Interpreta un hash de URL (#selector, #evaluacion, #anotador) en una vista válida o null.
 * @param {string | undefined} hash
 * @returns {'selector' | 'evaluacion' | 'anotador' | null}
 */
function parsearVistaDesdeHash(hash) {
  if (typeof hash !== 'string') {
    return null;
  }
  const limpio = hash.replace(/^#/, '').trim().toLowerCase();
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
 *   vistaInicial?: 'selector' | 'evaluacion' | 'anotador'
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

  const vistaInicial = opciones.vistaInicial ?? vistaDesdeHash ?? 'selector';
  const audio = crearControladorAudio(
    opciones.audioFactory ? { crearAudio: opciones.audioFactory } : undefined
  );

  const store = crearMesaStore({
    storage: opciones.storage,
    audio,
    vistaInicial,
  });

  const navContenedor = crearElemento('nav', {
    clase: 'mesa-nav',
    atributos: { 'aria-label': 'Secciones de la mesa' },
  });

  const avisoContenedor = crearElemento('div', {
    clase: 'aviso-region',
    atributos: { role: 'status', 'aria-live': 'polite' },
  });

  const vistaContenedor = crearElemento('div', {
    clase: 'vista-contenedor',
  });

  const shell = crearElemento('div', { clase: 'mesa-shell' }, [
    crearElemento('header', { clase: 'mesa-header' }, [
      crearElemento('div', { clase: 'marca-bloque' }, [
        crearElemento('h1', { clase: 'marca-titulo', texto: 'POVtruco' }),
        crearElemento('p', {
          clase: 'marca-subtitulo',
          texto: 'Asistente local de Truco argentino',
        }),
      ]),
      navContenedor,
    ]),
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

  function renderizar(estado) {
    const botonesNav = VISTAS_MESA.map((vista) => {
      const activa = estado.vistaActiva === vista;
      const etiqueta =
        vista === 'evaluacion' && estado.manoConfirmada
          ? `${ETIQUETAS_VISTA[vista]} (3)`
          : ETIQUETAS_VISTA[vista];

      return crearElemento('button', {
        clase: `nav-btn${activa ? ' activa' : ''}`,
        type: 'button',
        texto: etiqueta,
        atributos: {
          'aria-current': activa ? 'page' : null,
        },
        eventos: {
          click: () => store.navegarA(vista),
        },
      });
    });

    reemplazarContenido(navContenedor, botonesNav);

    if (estado.aviso) {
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
    if (estado.vistaActiva === 'evaluacion') {
      nodoVista = renderEvaluacionView(store, estado);
    } else if (estado.vistaActiva === 'anotador') {
      nodoVista = renderAnotadorView(store, estado);
    } else {
      nodoVista = renderSelectorView(store, estado);
    }

    reemplazarContenido(vistaContenedor, nodoVista);
    sincronizarHash(estado.vistaActiva);
  }

  const onHashChange = () => {
    const vistaHash = parsearVistaDesdeHash(globalThis.location?.hash);
    if (vistaHash) {
      store.navegarA(vistaHash);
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
