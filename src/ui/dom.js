/**
 * @module ui/dom
 * Helpers de renderizado DOM seguros anti-XSS.
 * Construye nodos exclusivamente con createElement, textContent, setAttribute seguro y replaceChildren.
 * Prohibido innerHTML, outerHTML, insertAdjacentHTML y document.write.
 */

import { sanitizarTextoSeguro } from '../domain/index.js';

const ATRIBUTOS_PROHIBIDOS = new Set(['srcdoc', 'formaction', 'style']);
const PROTOCOLO_INSEGURO = /^\s*(javascript|vbscript|data\s*:\s*text\/html)/i;

/**
 * Verifica si un par (nombre, valor) de atributo es seguro para setAttribute.
 * Bloquea manejadores de evento inline (on*), srcdoc, formaction y URLs javascript:.
 * @param {string} nombre
 * @param {string} valor
 * @returns {boolean}
 */
export function esAtributoSeguro(nombre, valor) {
  if (typeof nombre !== 'string' || nombre.trim().length === 0) {
    return false;
  }
  const normalizado = nombre.trim().toLowerCase();
  if (normalizado.startsWith('on') || ATRIBUTOS_PROHIBIDOS.has(normalizado)) {
    return false;
  }
  if ((normalizado === 'href' || normalizado === 'src') && PROTOCOLO_INSEGURO.test(String(valor))) {
    return false;
  }
  return true;
}

/**
 * Crea un elemento DOM de forma segura usando textContent y atributos filtrados.
 * @param {string} tag
 * @param {{
 *   clase?: string,
 *   texto?: string,
 *   sanitizarTexto?: boolean,
 *   atributos?: Record<string, string | number | boolean | null | undefined>,
 *   eventos?: Record<string, (ev: Event) => void>,
 *   disabled?: boolean,
 *   type?: string
 * }} [opciones]
 * @param {readonly (Node | string | null | undefined | false)[]} [hijos]
 * @param {Document} [doc]
 * @returns {HTMLElement}
 */
export function crearElemento(tag, opciones = {}, hijos = [], doc = globalThis.document) {
  const el = doc.createElement(tag);

  if (opciones.clase) {
    el.className = opciones.clase;
  }

  if (opciones.type !== undefined) {
    el.setAttribute('type', String(opciones.type));
  }

  if (opciones.disabled === true) {
    el.disabled = true;
    el.setAttribute('disabled', '');
  } else if (opciones.disabled === false) {
    el.disabled = false;
  }

  if (opciones.atributos && typeof opciones.atributos === 'object') {
    for (const [clave, valor] of Object.entries(opciones.atributos)) {
      if (valor === null || valor === undefined || valor === false) {
        continue;
      }
      const strVal = valor === true ? '' : String(valor);
      if (esAtributoSeguro(clave, strVal)) {
        el.setAttribute(clave, strVal);
      }
    }
  }

  if (opciones.texto !== undefined && opciones.texto !== null) {
    el.textContent = opciones.sanitizarTexto
      ? sanitizarTextoSeguro(String(opciones.texto), 200)
      : String(opciones.texto);
  }

  if (opciones.eventos && typeof opciones.eventos === 'object') {
    for (const [tipoEvento, handler] of Object.entries(opciones.eventos)) {
      if (typeof handler === 'function') {
        el.addEventListener(tipoEvento, handler);
      }
    }
  }

  for (const hijo of hijos) {
    if (hijo === null || hijo === undefined || hijo === false) {
      continue;
    }
    if (typeof hijo === 'string') {
      el.appendChild(doc.createTextNode(hijo));
    } else {
      el.appendChild(hijo);
    }
  }

  return el;
}

/**
 * Reemplaza el contenido de un contenedor usando replaceChildren sin tocar marcado HTML.
 * @param {Element} contenedor
 * @param {Node | readonly (Node | string | null | undefined | false)[]} nodos
 */
export function reemplazarContenido(contenedor, nodos) {
  const lista = Array.isArray(nodos) ? nodos.filter(Boolean) : nodos ? [nodos] : [];
  if (typeof contenedor.replaceChildren === 'function') {
    contenedor.replaceChildren(...lista);
    return;
  }
  while (contenedor.firstChild) {
    contenedor.removeChild(contenedor.firstChild);
  }
  for (const nodo of lista) {
    contenedor.appendChild(nodo);
  }
}
