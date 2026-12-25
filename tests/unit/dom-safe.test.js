import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  esAtributoSeguro,
  crearElemento,
  reemplazarContenido,
} from '../../src/ui/dom.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');

function crearDocumentoStub() {
  function crearNodoElemento(tag) {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    let textContentVal = '';

    return {
      tagName: tag.toUpperCase(),
      className: '',
      disabled: false,
      get textContent() {
        return textContentVal;
      },
      set textContent(v) {
        textContentVal = String(v);
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
      },
      getAttribute(k) {
        return attrs.has(k) ? attrs.get(k) : null;
      },
      addEventListener(type, fn) {
        listeners.set(type, fn);
      },
      appendChild(child) {
        children.push(child);
        return child;
      },
      replaceChildren(...nodes) {
        children.length = 0;
        children.push(...nodes);
      },
      get children() {
        return children;
      },
      _attrs: attrs,
      _listeners: listeners,
    };
  }

  return {
    createElement: crearNodoElemento,
    createTextNode(text) {
      return { nodeType: 3, textContent: String(text) };
    },
  };
}

describe('dom.js — Renderizado seguro anti-XSS (US3)', () => {
  it('usa textContent y replaceChildren, neutraliza payloads XSS y bloquea atributos on* / javascript:', () => {
    const doc = crearDocumentoStub();

    assert.equal(esAtributoSeguro('onclick', 'alert(1)'), false);
    assert.equal(esAtributoSeguro('onerror', 'alert(1)'), false);
    assert.equal(esAtributoSeguro('srcdoc', '<script>1</script>'), false);
    assert.equal(esAtributoSeguro('href', 'javascript:alert(1)'), false);
    assert.equal(esAtributoSeguro('aria-label', '7 de Oro'), true);

    const payload = '<script>alert(1)</script><img src=x onerror=alert(1)>';
    const el = crearElemento(
      'p',
      {
        clase: 'aviso',
        texto: payload,
        sanitizarTexto: true,
        atributos: {
          onclick: 'alert(1)',
          onerror: 'alert(1)',
          href: 'javascript:alert(1)',
          'aria-live': 'polite',
        },
      },
      [],
      doc
    );

    assert.doesNotMatch(el.textContent, /[<>"'`]/);
    assert.equal(el.getAttribute('onclick'), null);
    assert.equal(el.getAttribute('onerror'), null);
    assert.equal(el.getAttribute('href'), null);
    assert.equal(el.getAttribute('aria-live'), 'polite');

    const contenedor = doc.createElement('div');
    reemplazarContenido(contenedor, [el]);
    assert.equal(contenedor.children.length, 1);
    assert.strictEqual(contenedor.children[0], el);

    reemplazarContenido(contenedor, []);
    assert.equal(contenedor.children.length, 0);
  });

  it('ningún archivo de src/ui/ ni los adaptadores de escáner invoca innerHTML, outerHTML, insertAdjacentHTML ni document.write', async () => {
    const archivosAuditados = [
      'src/ui/dom.js',
      'src/ui/app.js',
      'src/ui/views/inicio-view.js',
      'src/ui/views/selector-view.js',
      'src/ui/views/evaluacion-view.js',
      'src/ui/views/anotador-view.js',
      'src/ui/views/escaner-view.js',
      'src/adapters/camera-controller.js',
      'src/adapters/local-ocr-engine.js',
      'src/adapters/scanner-normalizer.js',
      'src/adapters/scanner-hand-adapter.js',
    ];

    const patronProhibido = /\.(innerHTML|outerHTML|insertAdjacentHTML)\b|\bdocument\.write\s*\(/;

    for (const relPath of archivosAuditados) {
      const contenido = await fs.readFile(path.join(REPO_ROOT, relPath), 'utf8');
      assert.equal(
        patronProhibido.test(contenido),
        false,
        `Uso prohibido de inserción HTML insegura detectado en ${relPath}`
      );
    }
  });
});
