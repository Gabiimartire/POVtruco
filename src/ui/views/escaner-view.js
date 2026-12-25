/**
 * @module ui/views/escaner-view
 * Vista segura del escáner de cartas por cámara/OCR local (Fase 3):
 * - Construye todo el DOM con crearElemento/textContent (0 innerHTML, anti-XSS).
 * - Muestra botón persistente de fallback manual en un toque ("Elegir manualmente") en todas las fases.
 * - Presenta mensajes claros en español si getUserMedia es denegado o no está disponible.
 * - Soporta vista previa directa en alta confianza y confirmación explícita ante baja confianza,
 *   ambigüedad, > 3 cartas, duplicados o captura parcial (0–2).
 */

import { sanitizarTextoSeguro } from '../../domain/index.js';
import { formatearNombreCarta } from '../../adapters/presentation-formatter.js';
import { crearElemento } from '../dom.js';

/**
 * Formatea un valor de confianza [0..1] a porcentaje legible o texto sin dato.
 * @param {number | null} confianza
 * @returns {string}
 */
function formatearConfianza(confianza) {
  if (typeof confianza !== 'number' || !Number.isFinite(confianza)) {
    return 'sin confianza';
  }
  return `${Math.round(confianza * 100)}%`;
}

/**
 * Devuelve la etiqueta textual + simbólica (independiente del color) para un candidato.
 * @param {import('../../adapters/scanner-normalizer.js').CandidatoCartaValidado} candidato
 * @returns {{ clase: string, texto: string }}
 */
function obtenerInsigniaCandidato(candidato) {
  if (candidato.esAmbigua) {
    return {
      clase: 'badge-estado badge-alerta',
      texto: `⚠ Lectura ambigua — elegí opción (${formatearConfianza(candidato.confianza)})`,
    };
  }
  if (candidato.requiereRevision) {
    if (candidato.confianza === null) {
      return {
        clase: 'badge-estado badge-alerta',
        texto: '⚠ Confianza baja — revisar (sin dato)',
      };
    }
    return {
      clase: 'badge-estado badge-alerta',
      texto: `⚠ Confianza baja — revisar (${formatearConfianza(candidato.confianza)})`,
    };
  }
  return {
    clase: 'badge-estado badge-ok',
    texto: `✓ Confianza alta (${formatearConfianza(candidato.confianza)})`,
  };
}

/**
 * Renderiza la vista completa del escáner y panel de confirmación explícita.
 * @param {ReturnType<import('../../adapters/scanner-hand-adapter.js').crearAdaptadorEscaner>} scannerAdapter
 * @param {ReturnType<ReturnType<import('../../adapters/scanner-hand-adapter.js').crearAdaptadorEscaner>['obtenerEstado']>} estado
 * @param {{
 *   onIrAInicio?: () => void,
 *   onFallbackManual?: (resultado?: unknown) => void,
 *   doc?: Document
 * }} [acciones]
 * @returns {HTMLElement}
 */
export function renderEscanerView(scannerAdapter, estado, acciones = {}) {
  const doc = acciones.doc ?? globalThis.document;
  const el = (tag, opts = {}, hijos = []) => crearElemento(tag, opts, hijos, doc);

  const fase = estado?.fase ?? 'inactivo';
  const candidatos = Array.isArray(estado?.candidatos) ? estado.candidatos : [];
  const seleccionadasCount = estado?.excedeTresCartas
    ? candidatos.filter((c) => c.seleccionada).length
    : candidatos.length;
  const puedeConfirmar = seleccionadasCount === 3;

  const mensajeSeguro = sanitizarTextoSeguro(
    estado?.mensajeEstado || 'Pulsá Activar cámara para escanear tus 3 cartas o elegí manualmente.',
    200
  );

  // Firma superior (volver a portada)
  const firma = el('button', {
    clase: 'firma-autor firma-btn',
    type: 'button',
    texto: 'Gabriel Mártire©',
    atributos: { 'aria-label': 'Volver a la portada de TUTOTRUCO' },
    eventos: {
      click: () => acciones.onIrAInicio?.(),
    },
  });

  // Encabezado con acción persistente de fallback manual en un toque (visible en todas las fases)
  const barraAccionesFijas = el('div', { clase: 'escaner-barra-persistente' }, [
    el('button', {
      clase: 'btn-fallback-manual',
      type: 'button',
      texto: 'Elegir manualmente',
      atributos: {
        id: 'btn-fallback-manual',
        'aria-label': 'Cerrar escáner y elegir las cartas manualmente',
      },
      eventos: {
        click: () => {
          const res = scannerAdapter.activarFallbackManual();
          acciones.onFallbackManual?.(res?.resultado);
        },
      },
    }),
  ]);

  const encabezado = el('header', { clase: 'escaner-header' }, [
    el('h1', {
      clase: 'escaner-titulo',
      texto: 'Escanear mano',
    }),
    barraAccionesFijas,
  ]);

  // Región de estado accesible (aria-live) + alerta explícita ante error / no-disponible
  const esErrorODisponibilidad = fase === 'error' || fase === 'no-disponible';
  const regionEstado = el(
    'div',
    {
      clase: `escaner-estado${esErrorODisponibilidad ? ' escaner-estado-error' : ''}`,
      atributos: {
        id: 'escaner-mensaje-estado',
        role: esErrorODisponibilidad ? 'alert' : 'status',
        'aria-live': esErrorODisponibilidad ? 'assertive' : 'polite',
      },
    },
    [
      el('p', {
        clase: 'escaner-estado-texto',
        texto: mensajeSeguro,
        sanitizarTexto: true,
      }),
    ]
  );

  /** @type {HTMLElement[]} */
  const bloquesContenido = [regionEstado];

  // Área de video + controles de cámara cuando la cámara está disponible o activa
  if (fase !== 'no-disponible') {
    const videoEl = el('video', {
      clase: 'escaner-video',
      atributos: {
        id: 'escaner-video',
        playsinline: true,
        muted: true,
        autoplay: true,
        'aria-label': 'Vista previa de la cámara para escanear cartas',
      },
    });

    if (fase === 'escaneando' && estado.camaraActiva) {
      scannerAdapter.vincularVideo?.(videoEl);
      if (typeof videoEl.play === 'function') {
        try {
          const playRes = videoEl.play();
          if (playRes && typeof playRes.catch === 'function') {
            playRes.catch(() => {});
          }
        } catch {
          // Ignorar restricciones de autoplay en entornos restringidos.
        }
      }
    }

    const guiaEncuadre = el('div', {
      clase: 'escaner-guia-encuadre',
      atributos: { 'aria-hidden': 'true' },
    }, [
      el('span', {
        clase: 'escaner-guia-texto',
        texto: 'Ubicá tus 3 cartas dentro del recuadro',
      }),
    ]);

    const marcoVideo = el('div', { clase: 'escaner-marco-video' }, [
      videoEl,
      guiaEncuadre,
    ]);

    /** @type {HTMLElement[]} */
    const botonesCamara = [];

    if (fase === 'inactivo' || fase === 'error' || fase === 'solicitando-permiso') {
      botonesCamara.push(
        el('button', {
          clase: 'btn-escaner-primario',
          type: 'button',
          texto: fase === 'solicitando-permiso' ? 'Solicitando permiso...' : 'Activar cámara',
          disabled: fase === 'solicitando-permiso',
          atributos: {
            id: 'btn-activar-camara',
            'aria-label': 'Activar cámara para escanear tus 3 cartas',
          },
          eventos: {
            click: () => {
              void scannerAdapter.activarCamara();
            },
          },
        })
      );
    }

    if (fase === 'escaneando') {
      botonesCamara.push(
        el('button', {
          clase: 'btn-escaner-primario',
          type: 'button',
          texto: 'Capturar cartas',
          atributos: {
            id: 'btn-capturar-cartas',
            'aria-label': 'Capturar y analizar las 3 cartas en pantalla',
          },
          eventos: {
            click: () => {
              const cuadro = scannerAdapter.capturarCuadro?.(videoEl) ?? null;
              void scannerAdapter.procesarCuadro(cuadro);
            },
          },
        })
      );
    }

    if (fase !== 'requiere-confirmacion') {
      bloquesContenido.push(
        el('section', {
          clase: 'escaner-panel-camara',
          atributos: { 'aria-label': 'Captura de cámara local' },
        }, [
          marcoVideo,
          el('div', { clase: 'escaner-controles-camara' }, botonesCamara),
        ])
      );
    }
  }

  // Panel de vista previa / confirmación explícita
  if (fase === 'requiere-confirmacion') {
    /** @type {HTMLElement[]} */
    const insigniasGlobales = [];

    if (estado.vistaPreviaLista) {
      insigniasGlobales.push(
        el('span', {
          clase: 'badge-estado badge-ok',
          texto: '✓ Confianza alta — 3/3 cartas listas',
        })
      );
    }
    if (estado.esCapturaParcial) {
      insigniasGlobales.push(
        el('span', {
          clase: 'badge-estado badge-alerta',
          texto: `⚠ Captura parcial: ${candidatos.length}/3`,
        })
      );
    }
    if (estado.excedeTresCartas) {
      insigniasGlobales.push(
        el('span', {
          clase: 'badge-estado badge-alerta',
          texto: `⚠ Más de 3 cartas — elegí exactamente 3 (${seleccionadasCount}/3)`,
        })
      );
    }
    if (estado.duplicadosColapsados > 0) {
      insigniasGlobales.push(
        el('span', {
          clase: 'badge-estado badge-alerta',
          texto: `⚠ Duplicado descartado (${estado.duplicadosColapsados})`,
        })
      );
    }
    if (estado.descartadasInvalidas > 0) {
      insigniasGlobales.push(
        el('span', {
          clase: 'badge-estado badge-info',
          texto: `ℹ Lecturas fuera del mazo descartadas (${estado.descartadasInvalidas})`,
        })
      );
    }

    const nodosCandidatos = candidatos.map((candidato, indice) => {
      const nombreCarta = formatearNombreCarta(candidato.carta);
      const insignia = obtenerInsigniaCandidato(candidato);

      /** @type {HTMLElement[]} */
      const detalleHijos = [
        el('div', { clase: 'candidato-cabecera' }, [
          el('strong', {
            clase: 'candidato-nombre',
            texto: nombreCarta,
          }),
          el('span', {
            clase: insignia.clase,
            texto: insignia.texto,
          }),
        ]),
      ];

      if (candidato.textoCrudo) {
        detalleHijos.push(
          el('p', {
            clase: 'candidato-texto-crudo',
            texto: `Lectura OCR: ${sanitizarTextoSeguro(candidato.textoCrudo, 80)}`,
            sanitizarTexto: true,
          })
        );
      }

      if (Array.isArray(candidato.alternativasValidas) && candidato.alternativasValidas.length > 0) {
        const botonesAlt = candidato.alternativasValidas.map((alt) => {
          const etiquetaAlt = formatearNombreCarta(alt.carta);
          return el('button', {
            clase: 'btn-alternativa',
            type: 'button',
            texto: `Elegir ${etiquetaAlt} (${formatearConfianza(alt.confianza)})`,
            atributos: {
              'aria-label': `Reemplazar ${nombreCarta} por ${etiquetaAlt}`,
            },
            eventos: {
              click: () => scannerAdapter.seleccionarAlternativa(indice, alt.cartaInput),
            },
          });
        });

        detalleHijos.push(
          el('div', { clase: 'candidato-alternativas' }, botonesAlt)
        );
      }

      /** @type {HTMLElement[]} */
      const accionesTarjeta = [];

      if (estado.excedeTresCartas) {
        accionesTarjeta.push(
          el('button', {
            clase: `btn-toggle-candidato${candidato.seleccionada ? ' activo' : ''}`,
            type: 'button',
            texto: candidato.seleccionada ? '✓ Incluida en mano' : 'Incluir en mano',
            atributos: {
              'aria-pressed': candidato.seleccionada ? 'true' : 'false',
              'aria-label': `${candidato.seleccionada ? 'Quitar' : 'Incluir'} ${nombreCarta} en la mano`,
            },
            eventos: {
              click: () => scannerAdapter.alternarSeleccionCandidato(candidato.carta.id),
            },
          })
        );
      }

      accionesTarjeta.push(
        el('button', {
          clase: 'btn-descartar-candidato',
          type: 'button',
          texto: 'Descartar',
          atributos: {
            'aria-label': `Descartar ${nombreCarta}`,
          },
          eventos: {
            click: () => scannerAdapter.descartarCandidato(candidato.carta.id),
          },
        })
      );

      detalleHijos.push(el('div', { clase: 'candidato-acciones' }, accionesTarjeta));

      return el(
        'article',
        {
          clase: `escaner-candidato-card${candidato.requiereRevision ? ' requiere-revision' : ''}${candidato.seleccionada ? ' seleccionada' : ''}`,
        },
        detalleHijos
      );
    });

    const listaCandidatos =
      nodosCandidatos.length > 0
        ? el('div', { clase: 'escaner-lista-candidatos' }, nodosCandidatos)
        : el('p', {
            clase: 'escaner-sin-candidatos',
            texto: 'No se reconocieron cartas válidas en esta captura. Reescaneá o elegí manualmente.',
          });

    const botonesConfirmacion = el('div', { clase: 'escaner-acciones-confirmacion' }, [
      el('button', {
        clase: `btn-confirmar-escaner${puedeConfirmar ? ' listo' : ''}`,
        type: 'button',
        texto: 'Confirmar y evaluar',
        disabled: !puedeConfirmar,
        atributos: {
          id: 'btn-confirmar-escaner',
          'aria-label': 'Confirmar las 3 cartas escaneadas y evaluar la mano',
        },
        eventos: {
          click: () => scannerAdapter.confirmarLectura(),
        },
      }),
      el('button', {
        clase: 'btn-reescanear',
        type: 'button',
        texto: 'Reescanear',
        atributos: {
          id: 'btn-reescanear',
          'aria-label': 'Descartar lectura actual y volver a escanear',
        },
        eventos: {
          click: () => scannerAdapter.reescanear(),
        },
      }),
    ]);

    bloquesContenido.push(
      el(
        'section',
        {
          clase: 'escaner-panel-confirmacion',
          atributos: {
            'aria-label': estado.vistaPreviaLista
              ? 'Vista previa de mano escaneada'
              : 'Confirmación explícita de cartas escaneadas',
          },
        },
        [
          el('div', { clase: 'escaner-insignias-globales' }, insigniasGlobales),
          listaCandidatos,
          botonesConfirmacion,
        ]
      )
    );
  }

  return el('section', {
    clase: 'vista-escaner',
    atributos: { 'aria-label': 'Escáner local de cartas' },
  }, [
    firma,
    encabezado,
    ...bloquesContenido,
  ]);
}
