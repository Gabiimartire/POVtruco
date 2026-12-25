/**
 * @module ui/views/evaluacion-view
 * Vista segura de evaluación de mano alineada a la captura original mano-elegida.png:
 * calidad por carta, consulta "a qué mata" con modal por grupo, ENVIDO exacto (sin Flor)
 * y Señas y Comunicación.
 */

import { construirVistaEvaluacion } from '../../adapters/presentation-formatter.js';
import { crearElemento } from '../dom.js';

/** @type {Readonly<Record<string, Readonly<{ sena: string, dicho: string }>>>} */
const REFERENCIAS_SENAS = Object.freeze({
  '1-espada': Object.freeze({ sena: 'Levantar las cejas', dicho: 'La mejor (alcanza con la seña)' }),
  '1-basto': Object.freeze({ sena: 'Guiñar un ojo', dicho: 'La segunda (suele alcanzar con la seña)' }),
  '7-espada': Object.freeze({ sena: 'Sonreír hacia la derecha', dicho: 'Si pone Mato' }),
  '7-oro': Object.freeze({ sena: 'Sonreír hacia la izquierda', dicho: 'Hago primera' }),
  '3': Object.freeze({ sena: 'Morderse el labio inferior', dicho: 'Vengan / Pongo' }),
  '2': Object.freeze({ sena: 'Beso', dicho: 'Patito - Capaz pasa / Lo hago saltar' }),
  '1': Object.freeze({ sena: 'Abrí la boca como un pez', dicho: 'Falso - Pongo un falso para que salten' }),
  '12': Object.freeze({ sena: 'Fruncir el ceño', dicho: 'Un rey - Pongo algo muy tranqui' }),
  '11': Object.freeze({ sena: 'Apretar los labios', dicho: 'Caballo - Voy' }),
  '7-basto': Object.freeze({ sena: 'Cerrar los ojos', dicho: 'Un falso - Voy' }),
  '7-copa': Object.freeze({ sena: 'Cerrar los ojos', dicho: 'Un falso - Voy' }),
  '4': Object.freeze({ sena: 'Cerrar los ojos', dicho: 'Voy' }),
  '5': Object.freeze({ sena: 'Cerrar los ojos', dicho: 'Voy' }),
  '6': Object.freeze({ sena: 'Cerrar los ojos', dicho: 'Voy' }),
  '10': Object.freeze({ sena: 'Cerrar los ojos', dicho: 'Voy' }),
});

/**
 * Devuelve la etiqueta de calidad y clase visual original según el peso oficial 0..13.
 * @param {number} peso
 * @returns {{ lineas: string[], clase: string }}
 */
function obtenerCalidadVisual(peso) {
  if (peso <= 4) {
    return { lineas: ['Mala'], clase: 'calidad-mala' };
  }
  if (peso <= 7) {
    return { lineas: ['Media'], clase: 'calidad-media' };
  }
  if (peso <= 9) {
    return { lineas: ['Buena'], clase: 'calidad-buena' };
  }
  if (peso <= 11) {
    return { lineas: ['Muy Buena'], clase: 'calidad-muy-buena' };
  }
  return { lineas: ['Demasiado', 'BUENA'], clase: 'calidad-demasiado' };
}

/**
 * Devuelve el mensaje orientativo original según los puntos de envido.
 * @param {number} puntos
 * @returns {string}
 */
function obtenerConsejoEnvido(puntos) {
  if (puntos <= 23) {
    return 'Mmm... Muy poco para cantar/aceptar el envido';
  }
  if (puntos < 28) {
    return 'Estas justo, capaz para algo sirve';
  }
  if (puntos <= 30) {
    return 'Estas muuy bien';
  }
  return 'Si no ganas con esto, retirate';
}

/**
 * Crea una carta visual de baraja española (vertical, número arriba-izq y abajo-der, palo centrado).
 * @param {{ numero: number, palo: string }} carta
 * @param {string} [clasesExtra]
 * @returns {HTMLElement}
 */
function crearCartaVisual(carta, clasesExtra = '') {
  return crearElemento('div', {
    clase: `carta carta-${carta.palo}${clasesExtra ? ` ${clasesExtra}` : ''}`,
  }, [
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
  ]);
}

/**
 * Abre un modal seguro con todas las cartas de un grupo vencido ("Mata a todas estas").
 * @param {readonly { numero: number, palo: string, etiqueta: string }[]} grupo
 */
function abrirModalGrupo(grupo) {
  if (typeof globalThis.document === 'undefined' || !globalThis.document.body) {
    return;
  }

  const overlay = crearElemento('div', {
    clase: 'modal-overlay',
    atributos: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Mata a todas estas' },
  });

  function cerrar() {
    overlay.remove();
  }

  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) {
      cerrar();
    }
  });

  const modal = crearElemento('div', { clase: 'modal-cartas' }, [
    crearElemento('button', {
      clase: 'modal-cerrar',
      type: 'button',
      texto: '✖',
      atributos: { 'aria-label': 'Cerrar detalle de cartas' },
      eventos: { click: cerrar },
    }),
    crearElemento('h3', {
      clase: 'modal-titulo',
      texto: 'Mata a todas estas',
    }),
    crearElemento(
      'div',
      { clase: 'modal-grilla' },
      grupo.map((c) => crearCartaVisual(c, 'carta-lg'))
    ),
  ]);

  overlay.appendChild(modal);
  globalThis.document.body.appendChild(overlay);
}

/**
 * Renderiza el panel de "a qué mata" agrupado por nivel de jerarquía, más resumen de empata y pierde.
 * @param {NonNullable<ReturnType<typeof construirVistaEvaluacion>>['aQueMata']} aQueMata
 * @returns {HTMLElement}
 */
function renderPanelMata(aQueMata) {
  let contenidoMata;

  if (aQueMata.mata.cantidad === 0) {
    contenidoMata = crearElemento('div', {
      clase: 'aviso-no-mata',
      texto: 'No le gana a ninguna',
    });
  } else {
    /** @type {Map<number, typeof aQueMata.mata.cartas[number][]>} */
    const porPeso = new Map();
    for (const carta of aQueMata.mata.cartas) {
      const lista = porPeso.get(carta.peso) ?? [];
      lista.push(carta);
      porPeso.set(carta.peso, lista);
    }

    const pesosDesc = [...porPeso.keys()].sort((a, b) => b - a);

    const tarjetasGrupo = pesosDesc.map((peso) => {
      const grupo = porPeso.get(peso) ?? [];
      const base = grupo[0];
      const esMultiple = grupo.length > 1 && peso <= 9;

      const cartaBoton = crearElemento(
        'button',
        {
          clase: `carta carta-mata-item ${esMultiple ? 'carta-varias' : `carta-${base.palo}`}`,
          type: 'button',
          atributos: {
            'aria-label': esMultiple
              ? `${base.numero} de varios palos (${grupo.length} cartas)`
              : base.etiqueta,
          },
          eventos: {
            click: () => abrirModalGrupo(grupo),
          },
        },
        [
          crearElemento('div', { clase: 'carta-esquina carta-esquina-sup' }, [
            crearElemento('span', { texto: String(base.numero) }),
          ]),
          crearElemento('div', {
            clase: 'carta-palo',
            texto: esMultiple ? 'VARIAS' : base.palo.toUpperCase(),
          }),
          crearElemento('div', { clase: 'carta-esquina carta-esquina-inf' }, [
            crearElemento('span', { texto: String(base.numero) }),
          ]),
        ]
      );

      return crearElemento('div', { clase: 'grupo-mata-wrap' }, [
        cartaBoton,
        grupo.length > 1
          ? crearElemento('span', {
              clase: 'badge-cantidad',
              texto: `x${grupo.length}`,
            })
          : null,
      ]);
    });

    contenidoMata = crearElemento('div', { clase: 'grilla-mata' }, tarjetasGrupo);
  }

  const resumenComparacion = crearElemento('div', { clase: 'resumen-comparacion' }, [
    crearElemento('span', {
      clase: 'pill-resumen pill-mata',
      texto: `Mata: ${aQueMata.mata.cantidad}`,
    }),
    crearElemento('span', {
      clase: 'pill-resumen pill-empata',
      texto: `Empata: ${aQueMata.empata.cantidad}`,
    }),
    crearElemento('span', {
      clase: 'pill-resumen pill-pierde',
      texto: `Pierde: ${aQueMata.pierde.cantidad}`,
    }),
  ]);

  return crearElemento('section', {
    clase: 'panel-resultado-mata',
    atributos: { 'aria-label': `Cartas que mata ${aQueMata.cartaEtiqueta}` },
  }, [
    crearElemento('p', {
      clase: 'resultado-subtitulo',
      texto: `${aQueMata.cartaEtiqueta} — Nivel ${aQueMata.peso}/13`,
    }),
    resumenComparacion,
    contenidoMata,
  ]);
}

/**
 * Renderiza el panel de ENVIDO fiel al diseño original, usando el cálculo exacto del dominio (sin Flor).
 * @param {NonNullable<ReturnType<typeof construirVistaEvaluacion>>} vm
 * @param {NonNullable<ReturnType<ReturnType<import('../../adapters/mesa-store.js').crearMesaStore>['obtenerEstado']>['evaluacion']>} evaluacion
 * @returns {HTMLElement}
 */
function renderPanelEnvido(vm, evaluacion) {
  const cartasUsadas = evaluacion.envido.cartasUsadas;
  const puntos = vm.envido.puntos;

  const titulo = vm.envido.tieneEnvidoDePalo
    ? crearElemento('h2', { clase: 'envido-titulo' }, [
        'Con estas 2 cartas tenes ',
        crearElemento('span', { clase: 'envido-puntos-destaque', texto: String(puntos) }),
        ' para el envido',
      ])
    : crearElemento('h2', { clase: 'envido-titulo' }, [
        'Con esta carta tenes ',
        crearElemento('span', { clase: 'envido-puntos-destaque', texto: String(puntos) }),
        ' para el envido',
      ]);

  const filaCartas = crearElemento(
    'div',
    { clase: 'envido-cartas-fila' },
    cartasUsadas.map((c) => crearCartaVisual(c, 'carta-envido'))
  );

  return crearElemento('section', {
    clase: 'panel-resultado-envido',
    atributos: { 'aria-label': 'Resultado de envido' },
  }, [
    titulo,
    filaCartas,
    crearElemento('p', {
      clase: 'envido-consejo',
      texto: obtenerConsejoEnvido(puntos),
    }),
    crearElemento('p', {
      clase: 'envido-detalle',
      texto: vm.envido.descripcion,
    }),
  ]);
}

/**
 * Renderiza el panel de Señas y Comunicación para las 3 cartas elegidas.
 * @param {NonNullable<ReturnType<typeof construirVistaEvaluacion>>} vm
 * @returns {HTMLElement}
 */
function renderPanelSenas(vm) {
  const filas = vm.cartas.map((carta) => {
    const claveExacta = `${carta.numero}-${carta.palo}`;
    const claveNumero = String(carta.numero);
    const ref = REFERENCIAS_SENAS[claveExacta] ??
      REFERENCIAS_SENAS[claveNumero] ?? { sena: 'Sin seña', dicho: '' };

    return crearElemento('div', { clase: 'sena-fila' }, [
      crearCartaVisual(carta, 'carta-lg'),
      crearElemento('div', { clase: 'sena-textos' }, [
        crearElemento('div', {
          clase: 'sena-linea',
          texto: `Seña: ${ref.sena}`,
        }),
        crearElemento('div', {
          clase: 'sena-linea',
          texto: `Dicho: ${ref.dicho}`,
        }),
      ]),
    ]);
  });

  return crearElemento(
    'section',
    {
      clase: 'panel-resultado-senas',
      atributos: { 'aria-label': 'Señas y comunicación' },
    },
    filas
  );
}

/**
 * Renderiza la vista de evaluación de mano o estado vacío si no hay mano confirmada.
 * @param {ReturnType<import('../../adapters/mesa-store.js').crearMesaStore>} store
 * @param {ReturnType<ReturnType<import('../../adapters/mesa-store.js').crearMesaStore>['obtenerEstado']>} estado
 * @param {{
 *   panelActivo?: 'ninguno' | 'mata' | 'envido' | 'senas',
 *   onCambiarPanel?: (panel: 'ninguno' | 'mata' | 'envido' | 'senas') => void,
 *   onIrAInicio?: () => void
 * }} [opciones]
 * @returns {HTMLElement}
 */
export function renderEvaluacionView(store, estado, opciones = {}) {
  const vm = construirVistaEvaluacion(estado.evaluacion, estado.cartaInspeccionadaId);
  const panelActivo = opciones.panelActivo ?? 'ninguno';

  const firma = crearElemento('button', {
    clase: 'firma-autor firma-barra firma-btn',
    type: 'button',
    texto: 'Gabriel Mártire©',
    atributos: { 'aria-label': 'Volver a la portada de TUTOTRUCO' },
    eventos: {
      click: () => opciones.onIrAInicio?.(),
    },
  });

  if (!vm || !estado.evaluacion) {
    return crearElemento('div', { clase: 'vista-evaluacion' }, [
      firma,
      crearElemento('section', { clase: 'estado-vacio' }, [
        crearElemento('h1', {
          clase: 'evaluacion-titulo',
          texto: 'Todavía no hay una mano evaluada',
        }),
        crearElemento('p', {
          clase: 'estado-vacio-sub',
          texto: 'Elegí 3 cartas distintas en el selector para ver a qué cartas mata, tu envido y las señas.',
        }),
        crearElemento('button', {
          clase: 'btn-aceptar',
          type: 'button',
          texto: 'Elegir cartas',
          eventos: {
            click: () => store.navegarA('selector'),
          },
        }),
      ]),
    ]);
  }

  const barraSuperior = crearElemento('div', { clase: 'evaluacion-top-bar' }, [
    crearElemento('button', {
      clase: 'btn-reiniciar',
      type: 'button',
      texto: 'Reiniciar',
      eventos: {
        click: () => {
          store.limpiarMano();
          store.navegarA('selector');
        },
      },
    }),
    crearElemento('button', {
      clase: `btn-envido${panelActivo === 'envido' ? ' btn-envido-activo' : ''}`,
      type: 'button',
      texto: 'ENVIDO',
      atributos: {
        id: 'btn-tantos',
        'aria-pressed': panelActivo === 'envido' ? 'true' : 'false',
      },
      eventos: {
        click: () => opciones.onCambiarPanel?.('envido'),
      },
    }),
  ]);

  const titulo = crearElemento('h1', {
    clase: 'evaluacion-titulo',
    texto: 'Toca una carta para saber a que carta/s mata',
  });

  const botonSenas = crearElemento('div', { clase: 'senas-btn-wrap' }, [
    crearElemento('button', {
      clase: `btn-senas${panelActivo === 'senas' ? ' btn-senas-activo' : ''}`,
      type: 'button',
      texto: 'Señas y Comunicacion',
      atributos: {
        id: 'btn-senas',
        'aria-pressed': panelActivo === 'senas' ? 'true' : 'false',
      },
      eventos: {
        click: () => opciones.onCambiarPanel?.('senas'),
      },
    }),
  ]);

  const filaCartasElegidas = crearElemento(
    'div',
    {
      clase: 'cartas-seleccionadas-fila',
      atributos: {
        id: 'cartas-seleccionadas',
        'aria-label': 'Tus 3 cartas seleccionadas',
      },
    },
    vm.cartas.map((carta) => {
      const calidad = obtenerCalidadVisual(carta.peso);
      const estaInspeccionada = panelActivo === 'mata' && carta.esInspeccionada;

      const nodosCalidad = calidad.lineas.map((linea) =>
        crearElemento('span', { clase: 'calidad-linea', texto: linea })
      );

      return crearElemento('div', { clase: 'carta-evaluada-col' }, [
        crearElemento(
          'div',
          { clase: `calidad-texto ${calidad.clase}` },
          nodosCalidad
        ),
        crearElemento(
          'button',
          {
            clase: `carta carta-lg carta-${carta.palo}${estaInspeccionada ? ' carta-activa' : ''}`,
            type: 'button',
            atributos: {
              'aria-pressed': estaInspeccionada ? 'true' : 'false',
              'aria-label': `Ver a qué mata ${carta.etiqueta}, ${carta.etiquetaNivel}`,
            },
            eventos: {
              click: () => {
                store.inspeccionarCarta(carta.id);
                opciones.onCambiarPanel?.('mata');
              },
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
        ),
      ]);
    })
  );

  let panelResultado = null;
  if (panelActivo === 'mata') {
    panelResultado = renderPanelMata(vm.aQueMata);
  } else if (panelActivo === 'envido') {
    panelResultado = renderPanelEnvido(vm, estado.evaluacion);
  } else if (panelActivo === 'senas') {
    panelResultado = renderPanelSenas(vm);
  }

  return crearElemento('div', { clase: 'vista-evaluacion' }, [
    firma,
    barraSuperior,
    titulo,
    botonSenas,
    filaCartasElegidas,
    crearElemento(
      'div',
      {
        clase: 'evaluacion-resultados',
        atributos: { id: 'contenedor-de-cartas' },
      },
      [panelResultado]
    ),
  ]);
}
