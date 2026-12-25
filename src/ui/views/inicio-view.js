/**
 * @module ui/views/inicio-view
 * Portada de bienvenida (TUTOTRUCO) con acceso al selector de cartas y al anotador.
 */

import { crearElemento } from '../dom.js';

/**
 * Renderiza la pantalla de portada fiel a la captura original.
 * @param {{ onComenzar: () => void, onAnotador: () => void, onAbrirEscaner?: () => void }} acciones
 * @returns {HTMLElement}
 */
export function renderInicioView(acciones) {
  const botones = [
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
  ];

  if (typeof acciones.onAbrirEscaner === 'function') {
    botones.push(
      crearElemento('button', {
        clase: 'btn-inicio',
        type: 'button',
        texto: 'Escanear mano',
        atributos: {
          id: 'btn-inicio-escaner',
          'aria-label': 'Abrir escáner de cámara para escanear tu mano',
        },
        eventos: {
          click: () => acciones.onAbrirEscaner?.(),
        },
      })
    );
  }

  botones.push(
    crearElemento('button', {
      clase: 'btn-inicio animate-pulse',
      type: 'button',
      texto: 'Anotador',
      eventos: {
        click: () => acciones.onAnotador(),
      },
    })
  );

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
    crearElemento('div', { clase: 'inicio-acciones fade-in' }, botones),
  ]);
}
