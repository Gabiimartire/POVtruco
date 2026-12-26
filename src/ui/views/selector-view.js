/**
 * @module ui/views/selector-view
 * Vista segura del selector manual de 3 cartas distintas (baraja española de 40 cartas),
 * alineada visualmente a la captura original selector-de-cartas.png.
 */

import { obtenerCatalogoCartasPorPalo } from '../../adapters/manual-hand-adapter.js';
import { formatearNombreCarta } from '../../adapters/presentation-formatter.js';
import { crearElemento } from '../dom.js';

/**
 * Renderiza la vista del selector manual de 40 cartas.
 * @param {ReturnType<import('../../adapters/mesa-store.js').crearMesaStore>} store
 * @param {ReturnType<ReturnType<import('../../adapters/mesa-store.js').crearMesaStore>['obtenerEstado']>} estado
 * @param {{ onIrAInicio?: () => void, onConfirmarMano?: () => void, onAbrirEscaner?: () => void }} [acciones]
 * @returns {HTMLElement}
 */
export function renderSelectorView(store, estado, acciones = {}) {
  const catalogo = obtenerCatalogoCartasPorPalo();
  const idsSeleccionados = new Set(estado.seleccionEnCurso.map((c) => c.id));
  const cantidad = estado.seleccionEnCurso.length;

  const firma = crearElemento('button', {
    clase: 'firma-autor firma-btn',
    type: 'button',
    texto: 'Gabriel Mártire©',
    atributos: { 'aria-label': 'Volver a la portada de TUTOTRUCO' },
    eventos: {
      click: () => acciones.onIrAInicio?.(),
    },
  });

  const encabezado = crearElemento('header', { clase: 'selector-header' }, [
    crearElemento('h1', {
      clase: 'selector-titulo',
      texto: 'Elegí las 3 cartas que te tocaron',
    }),
  ]);

  const botonesSuperior = [
    crearElemento('button', {
      clase: `btn-aceptar${cantidad === 3 ? ' btn-aceptar-listo' : ''}`,
      type: 'button',
      texto: cantidad > 0 ? `Aceptar (${cantidad}/3)` : 'Aceptar',
      atributos: {
        id: 'btn-aceptar',
        'aria-label': `Aceptar mano seleccionada (${cantidad} de 3 cartas)`,
      },
      eventos: {
        click: () => (acciones.onConfirmarMano ? acciones.onConfirmarMano() : store.confirmarMano()),
      },
    }),
  ];

  if (typeof acciones.onAbrirEscaner === 'function') {
    botonesSuperior.push(
      crearElemento('button', {
        clase: 'btn-escanear-mano',
        type: 'button',
        texto: 'Escanear mano',
        atributos: {
          id: 'btn-abrir-escaner',
          'aria-label': 'Abrir escáner de cámara para escanear tu mano',
        },
        eventos: {
          click: () => acciones.onAbrirEscaner?.(),
        },
      })
    );
  }

  const botonAceptar = crearElemento('div', { clase: 'selector-aceptar-wrap' }, botonesSuperior);

  const todasLasCartas = catalogo.flatMap((grupo) => grupo.cartas);

  const nodosCartas = todasLasCartas.map((carta) => {
    const estaSeleccionada = idsSeleccionados.has(carta.id);
    const etiqueta = formatearNombreCarta(carta);

    return crearElemento(
      'button',
      {
        clase: `carta carta-${carta.palo}${estaSeleccionada ? ' seleccionada' : ''}`,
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
        crearElemento('div', { clase: 'carta-esquina carta-esquina-sup' }, [
          crearElemento('span', { texto: String(carta.numero) }),
        ]),
        crearElemento('div', {
          clase: 'carta-palo',
          texto: carta.palo.toUpperCase(),
        }),
        crearElemento('div', { clase: 'carta-esquina carta-esquina-inf' }, [
          crearElemento('span', { texto: String(carta.numero) }),
        ]),
      ]
    );
  });

  const grillaMazo = crearElemento(
    'div',
    {
      clase: 'grilla-mazo',
      atributos: {
        id: 'contenedor-de-cartas',
        role: 'group',
        'aria-label': 'Baraja española de 40 cartas',
      },
    },
    nodosCartas
  );

  const footerReset = crearElemento('footer', { clase: 'selector-footer' }, [
    crearElemento('button', {
      clase: 'btn-reset-flotante',
      type: 'button',
      texto: 'Reset',
      atributos: {
        id: 'btn-reset',
        'aria-label': 'Limpiar cartas seleccionadas',
      },
      eventos: {
        click: () => store.limpiarMano(),
      },
    }),
  ]);

  return crearElemento('div', { clase: 'vista-selector' }, [
    firma,
    encabezado,
    crearElemento('div', { clase: 'selector-main' }, [
      botonAceptar,
      grillaMazo,
    ]),
    footerReset,
  ]);
}
