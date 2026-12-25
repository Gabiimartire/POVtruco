/**
 * @module ui/views/evaluacion-view
 * Vista segura de evaluación de mano: jerarquía 0–13, envido sin Flor y "a qué mata"
 * diferenciando explícitamente Mata, Empata y Pierde.
 */

import { construirVistaEvaluacion } from '../../adapters/presentation-formatter.js';
import { crearElemento } from '../dom.js';

/** @type {Readonly<Record<'alta' | 'media' | 'baja', string>>} */
const ETIQUETA_FUERZA = Object.freeze({
  alta: 'Fuerza alta',
  media: 'Fuerza media',
  baja: 'Fuerza baja',
});

/**
 * Construye una sección accesible para un grupo de comparación (mata / empata / pierde).
 * @param {string} titulo
 * @param {string} claseTipo
 * @param {{ cantidad: number, etiquetaVacia: string, cartas: readonly { etiqueta: string, peso: number }[] }} grupo
 * @returns {HTMLElement}
 */
function crearSeccionGrupo(titulo, claseTipo, grupo) {
  const contenido =
    grupo.cantidad === 0
      ? crearElemento('p', {
          clase: 'grupo-vacio',
          texto: grupo.etiquetaVacia,
        })
      : crearElemento(
          'ul',
          { clase: 'lista-comparacion' },
          grupo.cartas.map((carta) =>
            crearElemento('li', { clase: 'item-comparacion' }, [
              crearElemento('span', { clase: 'item-carta-nombre', texto: carta.etiqueta }),
              crearElemento('span', {
                clase: 'item-carta-nivel',
                texto: `Nivel ${carta.peso}/13`,
              }),
            ])
          )
        );

  return crearElemento('section', { clase: `panel-comparacion ${claseTipo}` }, [
    crearElemento('div', { clase: 'panel-comparacion-header' }, [
      crearElemento('h4', { clase: 'panel-comparacion-titulo', texto: titulo }),
      crearElemento('span', {
        clase: 'contador-badge',
        texto: `${grupo.cantidad} ${grupo.cantidad === 1 ? 'carta' : 'cartas'}`,
      }),
    ]),
    contenido,
  ]);
}

/**
 * Renderiza la vista de evaluación de mano o un estado vacío accesible si no hay mano cargada.
 * @param {ReturnType<import('../../adapters/mesa-store.js').crearMesaStore>} store
 * @param {ReturnType<ReturnType<import('../../adapters/mesa-store.js').crearMesaStore>['obtenerEstado']>} estado
 * @returns {HTMLElement}
 */
export function renderEvaluacionView(store, estado) {
  const vm = construirVistaEvaluacion(estado.evaluacion, estado.cartaInspeccionadaId);

  if (!vm) {
    return crearElemento('section', { clase: 'estado-vacio' }, [
      crearElemento('h2', {
        clase: 'vista-titulo',
        texto: 'Todavía no hay una mano evaluada',
      }),
      crearElemento('p', {
        clase: 'vista-subtitulo',
        texto: 'Seleccioná 3 cartas distintas en el selector manual para ver su jerarquía (0–13), envido exacto y a qué cartas mata, empata o pierde.',
      }),
      crearElemento('button', {
        clase: 'btn btn-primario',
        type: 'button',
        texto: 'Ir al selector manual',
        eventos: {
          click: () => store.navegarA('selector'),
        },
      }),
    ]);
  }

  const panelEnvido = crearElemento(
    'section',
    {
      clase: 'panel-envido',
      atributos: { 'aria-label': 'Resultado de envido' },
    },
    [
      crearElemento('div', { clase: 'envido-header' }, [
        crearElemento('h2', { clase: 'vista-titulo', texto: 'Envido de tu mano' }),
        crearElemento('span', {
          clase: 'envido-puntaje',
          texto: `${vm.envido.puntos} pts`,
        }),
      ]),
      crearElemento('p', {
        clase: 'envido-descripcion',
        texto: vm.envido.descripcion,
      }),
    ]
  );

  const tarjetasMano = vm.cartas.map((carta) =>
    crearElemento(
      'button',
      {
        clase: `tarjeta-evaluada fuerza-${carta.categoriaFuerza}${carta.esInspeccionada ? ' activa' : ''}`,
        type: 'button',
        atributos: {
          'aria-pressed': carta.esInspeccionada ? 'true' : 'false',
          'aria-label': `Inspeccionar a qué mata ${carta.etiqueta}, ${carta.etiquetaNivel}`,
        },
        eventos: {
          click: () => store.inspeccionarCarta(carta.id),
        },
      },
      [
        crearElemento('span', { clase: 'tarjeta-nombre', texto: carta.etiqueta }),
        crearElemento('span', { clase: 'tarjeta-nivel', texto: carta.etiquetaNivel }),
        crearElemento('span', {
          clase: `badge-fuerza fuerza-${carta.categoriaFuerza}`,
          texto: ETIQUETA_FUERZA[carta.categoriaFuerza],
        }),
        carta.esInspeccionada
          ? crearElemento('span', { clase: 'badge-inspeccion', texto: 'Consultando "a qué mata"' })
          : crearElemento('span', { clase: 'badge-inspeccion-hint', texto: 'Tocá para consultar' }),
      ]
    )
  );

  const panelJerarquia = crearElemento(
    'section',
    {
      clase: 'panel-jerarquia',
      atributos: { 'aria-label': 'Jerarquía oficial de tus 3 cartas' },
    },
    [
      crearElemento('h3', {
        clase: 'seccion-titulo',
        texto: 'Jerarquía oficial de tus cartas (niveles 0 a 13)',
      }),
      crearElemento('div', { clase: 'grilla-mano-evaluada' }, tarjetasMano),
    ]
  );

  const panelAQueMata = crearElemento(
    'section',
    {
      clase: 'panel-a-que-mata',
      atributos: { 'aria-label': 'Consulta a qué mata' },
    },
    [
      crearElemento('div', { clase: 'a-que-mata-header' }, [
        crearElemento('h3', {
          clase: 'seccion-titulo',
          texto: `¿A qué mata ${vm.aQueMata.cartaEtiqueta}?`,
        }),
        crearElemento('p', {
          clase: 'vista-subtitulo',
          texto: `Nivel ${vm.aQueMata.peso}/13 comparado contra las otras 39 cartas de la baraja.`,
        }),
      ]),
      crearElemento('div', { clase: 'grilla-comparaciones' }, [
        crearSeccionGrupo('Mata', 'grupo-mata', vm.aQueMata.mata),
        crearSeccionGrupo('Empata', 'grupo-empata', vm.aQueMata.empata),
        crearSeccionGrupo('Pierde', 'grupo-pierde', vm.aQueMata.pierde),
      ]),
    ]
  );

  const accionesPie = crearElemento('div', { clase: 'acciones-primarias' }, [
    crearElemento('button', {
      clase: 'btn btn-secundario',
      type: 'button',
      texto: 'Modificar cartas',
      eventos: {
        click: () => store.navegarA('selector'),
      },
    }),
    crearElemento('button', {
      clase: 'btn btn-peligro',
      type: 'button',
      texto: 'Nueva mano',
      eventos: {
        click: () => {
          store.limpiarMano();
          store.navegarA('selector');
        },
      },
    }),
  ]);

  return crearElemento('div', { clase: 'vista-evaluacion' }, [
    panelEnvido,
    panelJerarquia,
    panelAQueMata,
    accionesPie,
  ]);
}
