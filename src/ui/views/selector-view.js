/**
 * @module ui/views/selector-view
 * Vista segura del selector manual de 3 cartas distintas (baraja española de 40 cartas).
 */

import { obtenerCatalogoCartasPorPalo } from '../../adapters/manual-hand-adapter.js';
import {
  formatearPalo,
  formatearNombreCarta,
} from '../../adapters/presentation-formatter.js';
import { crearElemento } from '../dom.js';

/** @type {Readonly<Record<string, string>>} */
const SIMBOLOS_PALO = Object.freeze({
  oro: '●',
  copa: '▼',
  espada: '⚔',
  basto: '♣',
});

/**
 * Renderiza la vista del selector manual de 40 cartas.
 * @param {ReturnType<import('../../adapters/mesa-store.js').crearMesaStore>} store
 * @param {ReturnType<ReturnType<import('../../adapters/mesa-store.js').crearMesaStore>['obtenerEstado']>} estado
 * @returns {HTMLElement}
 */
export function renderSelectorView(store, estado) {
  const catalogo = obtenerCatalogoCartasPorPalo();
  const idsSeleccionados = new Set(estado.seleccionEnCurso.map((c) => c.id));
  const cantidad = estado.seleccionEnCurso.length;

  const encabezado = crearElemento('div', { clase: 'vista-header' }, [
    crearElemento('div', {}, [
      crearElemento('h2', { clase: 'vista-titulo', texto: 'Selector manual de mano' }),
      crearElemento('p', {
        clase: 'vista-subtitulo',
        texto: 'Elegí 3 cartas distintas de la baraja española (sin 8 ni 9) para ver su jerarquía, envido y a qué mata.',
      }),
    ]),
    crearElemento('div', {
      clase: 'progreso-badge',
      texto: `Progreso: ${cantidad}/3 cartas`,
      atributos: { 'aria-live': 'polite' },
    }),
  ]);

  const chipsSeleccion =
    cantidad === 0
      ? [
          crearElemento('p', {
            clase: 'seleccion-vacia',
            texto: 'Todavía no elegiste cartas. Tocá 3 cartas del mazo para armar tu mano.',
          }),
        ]
      : estado.seleccionEnCurso.map((carta) =>
          crearElemento(
            'button',
            {
              clase: `chip-carta palo-${carta.palo}`,
              type: 'button',
              texto: `${formatearNombreCarta(carta)} ✕`,
              atributos: {
                'aria-label': `Quitar ${formatearNombreCarta(carta)} de la mano`,
              },
              eventos: {
                click: () => store.alternarCartaSeleccion(carta.numero, carta.palo),
              },
            }
          )
        );

  const barraSeleccion = crearElemento('section', {
    clase: 'panel-seleccion',
    atributos: { 'aria-label': 'Cartas seleccionadas' },
  }, [
    crearElemento('div', { clase: 'chips-lista' }, chipsSeleccion),
    crearElemento('div', { clase: 'acciones-primarias' }, [
      crearElemento('button', {
        clase: 'btn btn-primario',
        type: 'button',
        texto: 'Evaluar mano',
        disabled: cantidad !== 3,
        eventos: {
          click: () => store.confirmarMano(),
        },
      }),
      crearElemento('button', {
        clase: 'btn btn-secundario',
        type: 'button',
        texto: 'Limpiar',
        disabled: cantidad === 0 && estado.manoConfirmada === null,
        eventos: {
          click: () => store.limpiarMano(),
        },
      }),
    ]),
  ]);

  const gruposPalo = catalogo.map((grupo) => {
    const nombrePalo = formatearPalo(grupo.palo);
    const simbolo = SIMBOLOS_PALO[grupo.palo] ?? '';

    const botonesCartas = grupo.cartas.map((carta) => {
      const estaSeleccionada = idsSeleccionados.has(carta.id);
      const etiqueta = formatearNombreCarta(carta);

      return crearElemento(
        'button',
        {
          clase: `carta-btn palo-${carta.palo}${estaSeleccionada ? ' seleccionada' : ''}`,
          type: 'button',
          atributos: {
            'aria-pressed': estaSeleccionada ? 'true' : 'false',
            'aria-label': `${etiqueta}${estaSeleccionada ? ' (seleccionada)' : ''}`,
          },
          eventos: {
            click: () => store.alternarCartaSeleccion(carta.numero, carta.palo),
          },
        },
        [
          crearElemento('span', { clase: 'carta-numero', texto: String(carta.numero) }),
          crearElemento('span', { clase: 'carta-palo-texto', texto: nombrePalo }),
          estaSeleccionada
            ? crearElemento('span', { clase: 'carta-marca', texto: 'Elegida' })
            : null,
        ]
      );
    });

    return crearElemento(
      'section',
      {
        clase: `grupo-palo grupo-${grupo.palo}`,
        atributos: { 'aria-label': `Cartas de ${nombrePalo}` },
      },
      [
        crearElemento('h3', {
          clase: 'grupo-palo-titulo',
          texto: `${simbolo} ${nombrePalo}`,
        }),
        crearElemento('div', { clase: 'grilla-cartas' }, botonesCartas),
      ]
    );
  });

  return crearElemento('div', { clase: 'vista-selector' }, [
    encabezado,
    barraSeleccion,
    crearElemento('div', { clase: 'catalogo-palos' }, gruposPalo),
  ]);
}
