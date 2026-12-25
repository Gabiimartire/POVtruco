/**
 * @module ui/views/anotador-view
 * Vista segura del anotador interactivo 0–30 (malas 0–15, buenas 16–30, fósforos con alt,
 * deshacer paso a paso, reinicio y control de silencio de audio).
 */

import { construirVistaAnotador } from '../../adapters/presentation-formatter.js';
import { crearElemento } from '../dom.js';

/**
 * Renderiza la tarjeta de un equipo ("Nosotros" o "Ellos").
 * @param {ReturnType<import('../../adapters/mesa-store.js').crearMesaStore>} store
 * @param {ReturnType<typeof construirVistaAnotador>['nosotros']} equipo
 * @returns {HTMLElement}
 */
function renderColumnaEquipo(store, equipo) {
  const cajas = equipo.cajasFosforos.map((caja) =>
    crearElemento('div', { clase: 'caja-fosforo' }, [
      crearElemento('img', {
        clase: 'img-fosforo',
        atributos: {
          src: caja.imagen,
          alt: caja.alt,
          width: '80',
          height: '80',
        },
      }),
    ])
  );

  return crearElemento(
    'section',
    {
      clase: `equipo-card zona-${equipo.zona}${equipo.gano ? ' equipo-ganador' : ''}`,
      atributos: { 'aria-label': `Puntaje de ${equipo.nombreVisible}` },
    },
    [
      crearElemento('div', { clase: 'equipo-header' }, [
        crearElemento('h3', { clase: 'equipo-nombre', texto: equipo.nombreVisible }),
        crearElemento('span', {
          clase: `zona-badge zona-${equipo.zona}`,
          texto: equipo.etiquetaZona,
        }),
      ]),
      crearElemento('div', {
        clase: 'equipo-puntaje',
        texto: String(equipo.puntos),
        atributos: {
          'aria-label': `${equipo.nombreVisible}: ${equipo.puntos} puntos, ${equipo.etiquetaZona}`,
        },
      }),
      crearElemento('div', { clase: 'fosforos-grid' }, cajas),
      crearElemento('div', { clase: 'equipo-controles' }, [
        crearElemento('button', {
          clase: 'btn btn-control btn-restar',
          type: 'button',
          texto: '−1',
          disabled: !equipo.puedeRestar,
          atributos: {
            'aria-label': `Restar 1 punto a ${equipo.nombreVisible}`,
          },
          eventos: {
            click: () => store.restarAnotador(equipo.id, 1),
          },
        }),
        crearElemento('button', {
          clase: 'btn btn-control btn-sumar',
          type: 'button',
          texto: '+1',
          disabled: !equipo.puedeSumar,
          atributos: {
            'aria-label': `Sumar 1 punto a ${equipo.nombreVisible}`,
          },
          eventos: {
            click: () => store.sumarAnotador(equipo.id, 1),
          },
        }),
      ]),
    ]
  );
}

/**
 * Renderiza la vista completa del anotador 0–30.
 * @param {ReturnType<import('../../adapters/mesa-store.js').crearMesaStore>} store
 * @param {ReturnType<ReturnType<import('../../adapters/mesa-store.js').crearMesaStore>['obtenerEstado']>} estado
 * @returns {HTMLElement}
 */
export function renderAnotadorView(store, estado) {
  const vm = construirVistaAnotador(estado.anotador);

  const encabezado = crearElemento('div', { clase: 'vista-header' }, [
    crearElemento('div', {}, [
      crearElemento('h2', { clase: 'vista-titulo', texto: 'Anotador a 30 puntos' }),
      crearElemento('p', {
        clase: 'vista-subtitulo',
        texto: 'Malas de 0 a 15 y Buenas de 16 a 30. Tope automático en 0 y 30.',
      }),
    ]),
  ]);

  const bannerGanador = vm.mensajeGanador
    ? crearElemento('div', {
        clase: 'banner-victoria',
        texto: vm.mensajeGanador,
        atributos: { role: 'status', 'aria-live': 'polite' },
      })
    : null;

  const tablero = crearElemento('div', { clase: 'tablero-anotador' }, [
    renderColumnaEquipo(store, vm.nosotros),
    renderColumnaEquipo(store, vm.ellos),
  ]);

  const barraAcciones = crearElemento('div', { clase: 'acciones-anotador' }, [
    crearElemento('button', {
      clase: 'btn btn-secundario',
      type: 'button',
      texto: 'Deshacer',
      disabled: !vm.puedeDeshacer,
      eventos: {
        click: () => store.deshacerAnotador(),
      },
    }),
    crearElemento('button', {
      clase: 'btn btn-peligro',
      type: 'button',
      texto: 'Reiniciar',
      eventos: {
        click: () => store.reiniciarAnotador(),
      },
    }),
    crearElemento('button', {
      clase: 'btn btn-secundario',
      type: 'button',
      texto: estado.audioSilenciado ? 'Sonido: Silenciado' : 'Sonido: Activado',
      atributos: {
        'aria-pressed': estado.audioSilenciado ? 'true' : 'false',
      },
      eventos: {
        click: () => store.alternarSilencioAudio(),
      },
    }),
  ]);

  return crearElemento('div', { clase: 'vista-anotador' }, [
    encabezado,
    bannerGanador,
    tablero,
    barraAcciones,
  ]);
}
