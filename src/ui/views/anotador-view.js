/**
 * @module ui/views/anotador-view
 * Vista segura del anotador interactivo 0–30 (malas 0–15 en rojo, buenas 16–30 en verde,
 * fósforos con alt, deshacer paso a paso, reinicio y control de silencio de audio).
 */

import { construirVistaAnotador } from '../../adapters/presentation-formatter.js';
import { crearElemento } from '../dom.js';

/**
 * Renderiza la columna de encabezado de un equipo.
 * @param {ReturnType<typeof construirVistaAnotador>['nosotros']} equipo
 * @returns {HTMLElement}
 */
function renderCabeceraEquipo(equipo) {
  return crearElemento('div', {
    clase: `anotador-col-header${equipo.gano ? ' equipo-ganador' : ''}`,
  }, [
    crearElemento('h2', { clase: 'anotador-equipo-titulo' }, [
      `${equipo.nombreVisible}: `,
      crearElemento('span', {
        clase: 'anotador-puntaje-num',
        texto: String(equipo.puntos),
      }),
    ]),
    crearElemento('span', {
      clase: `zona-badge zona-${equipo.zona}`,
      texto: equipo.etiquetaZona,
    }),
  ]);
}

/**
 * Renderiza la columna clickeable de 3 cajas de fósforos para sumar +1 punto.
 * @param {ReturnType<import('../../adapters/mesa-store.js').crearMesaStore>} store
 * @param {ReturnType<typeof construirVistaAnotador>['nosotros']} equipo
 * @returns {HTMLElement}
 */
function renderColumnaFosforos(store, equipo) {
  const imagenes = equipo.cajasFosforos.map((caja) =>
    crearElemento('img', {
      clase: 'img-fosforo',
      atributos: {
        src: caja.imagen,
        alt: caja.alt,
        width: '80',
        height: '80',
      },
    })
  );

  return crearElemento(
    'button',
    {
      clase: `anotador-columna zona-${equipo.zona}`,
      type: 'button',
      disabled: !equipo.puedeSumar,
      atributos: {
        'aria-label': `Sumar 1 punto a ${equipo.nombreVisible} (${equipo.puntos} puntos, ${equipo.etiquetaZona})`,
      },
      eventos: {
        click: () => store.sumarAnotador(equipo.id, 1),
      },
    },
    [
      ...imagenes,
      crearElemento('span', {
        clase: 'anotador-tap-hint',
        texto: equipo.puedeSumar ? 'Tocá para +1' : '30 pts',
      }),
    ]
  );
}

/**
 * Renderiza la vista completa del anotador 0–30 alineada al diseño original.
 * @param {ReturnType<import('../../adapters/mesa-store.js').crearMesaStore>} store
 * @param {ReturnType<ReturnType<import('../../adapters/mesa-store.js').crearMesaStore>['obtenerEstado']>} estado
 * @param {{ onIrAInicio?: () => void, onIrASelector?: () => void }} [acciones]
 * @returns {HTMLElement}
 */
export function renderAnotadorView(store, estado, acciones = {}) {
  const vm = construirVistaAnotador(estado.anotador);

  const barraSuperior = crearElemento('div', { clase: 'anotador-top-bar' }, [
    crearElemento('button', {
      clase: 'firma-autor firma-btn',
      type: 'button',
      texto: 'Gabriel Mártire©',
      atributos: { 'aria-label': 'Volver a la portada de TUTOTRUCO' },
      eventos: {
        click: () => acciones.onIrAInicio?.(),
      },
    }),
    crearElemento('button', {
      clase: 'btn-volver-cartas',
      type: 'button',
      texto: 'Cartas',
      eventos: {
        click: () => acciones.onIrASelector?.(),
      },
    }),
  ]);

  const bannerGanador = vm.mensajeGanador
    ? crearElemento('div', {
        clase: 'banner-victoria',
        texto: vm.mensajeGanador,
        atributos: { role: 'status', 'aria-live': 'polite' },
      })
    : null;

  const filaCabecera = crearElemento('div', { clase: 'anotador-fila-header' }, [
    renderCabeceraEquipo(vm.nosotros),
    renderCabeceraEquipo(vm.ellos),
  ]);

  const filaFosforos = crearElemento('div', { clase: 'anotador-fila-tablero' }, [
    renderColumnaFosforos(store, vm.nosotros),
    renderColumnaFosforos(store, vm.ellos),
  ]);

  const controles = crearElemento('div', { clase: 'anotador-controles' }, [
    crearElemento('div', { clase: 'anotador-fila-restar' }, [
      crearElemento('button', {
        clase: 'btn-anotador btn-sacar',
        type: 'button',
        texto: 'Sacar 1',
        disabled: !vm.nosotros.puedeRestar,
        atributos: {
          'aria-label': `Restar 1 punto a ${vm.nosotros.nombreVisible}`,
        },
        eventos: {
          click: () => store.restarAnotador(vm.nosotros.id, 1),
        },
      }),
      crearElemento('button', {
        clase: 'btn-anotador btn-sacar',
        type: 'button',
        texto: 'Sacar 1',
        disabled: !vm.ellos.puedeRestar,
        atributos: {
          'aria-label': `Restar 1 punto a ${vm.ellos.nombreVisible}`,
        },
        eventos: {
          click: () => store.restarAnotador(vm.ellos.id, 1),
        },
      }),
    ]),
    crearElemento('div', { clase: 'anotador-fila-acciones' }, [
      crearElemento('button', {
        clase: 'btn-anotador btn-deshacer',
        type: 'button',
        texto: 'Deshacer',
        disabled: !vm.puedeDeshacer,
        eventos: {
          click: () => store.deshacerAnotador(),
        },
      }),
      crearElemento('button', {
        clase: 'btn-anotador btn-reset-anotador',
        type: 'button',
        texto: 'Reset',
        eventos: {
          click: () => store.reiniciarAnotador(),
        },
      }),
      crearElemento('button', {
        clase: 'btn-anotador btn-audio',
        type: 'button',
        texto: estado.audioSilenciado ? 'Sonido: Off' : 'Sonido: On',
        atributos: {
          'aria-pressed': estado.audioSilenciado ? 'true' : 'false',
        },
        eventos: {
          click: () => store.alternarSilencioAudio(),
        },
      }),
    ]),
  ]);

  return crearElemento('div', { clase: 'vista-anotador' }, [
    barraSuperior,
    bannerGanador,
    filaCabecera,
    filaFosforos,
    controles,
  ]);
}
