/**
 * @module ui/views/inicio-view
 * Portada de bienvenida (TUTOTRUCO) con acceso al selector de cartas y al anotador.
 */

import { crearElemento } from '../dom.js';

/**
 * Renderiza la pantalla de portada fiel a la captura original.
 * @param {{ onComenzar: () => void, onAnotador: () => void }} acciones
 * @returns {HTMLElement}
 */
export function renderInicioView(acciones) {
  return crearElemento('section', {
    clase: 'vista-inicio',
    atributos: { 'aria-label': 'Portada TUTOTRUCO' },
  }, [
    crearElemento('div', {
      clase: 'firma-autor firma-inicio',
      texto: 'Gabriel Mártire©',
    }),
    crearElemento('header', { clase: 'inicio-header fade-in' }, [
      crearElemento('h1', {
        clase: 'inicio-titulo',
        texto: 'TUTOTRUCO',
      }),
    ]),
    crearElemento('div', { clase: 'inicio-acciones fade-in' }, [
      crearElemento('h2', {
        clase: 'inicio-subtitulo',
        texto: 'Haga click en comenzar',
      }),
      crearElemento('button', {
        clase: 'btn-inicio animate-pulse',
        type: 'button',
        texto: 'Comenzar',
        eventos: {
          click: () => acciones.onComenzar(),
        },
      }),
      crearElemento('button', {
        clase: 'btn-inicio animate-pulse',
        type: 'button',
        texto: 'Anotador',
        eventos: {
          click: () => acciones.onAnotador(),
        },
      }),
    ]),
  ]);
}
