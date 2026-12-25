import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  UMBRAL_CONFIANZA_DEFECTO,
  MARGEN_AMBIGUEDAD_DEFECTO,
  normalizarLecturasEscaner,
  extraerCartasParaFallback,
} from '../../src/adapters/scanner-normalizer.js';

describe('scanner-normalizer.js — Validación SSOT 40 cartas y políticas de confirmación explícita', () => {
  it('expone umbrales conservadores por defecto (0.85 y 0.15)', () => {
    assert.equal(UMBRAL_CONFIANZA_DEFECTO, 0.85);
    assert.equal(MARGEN_AMBIGUEDAD_DEFECTO, 0.15);
  });

  it('acepta 3 cartas válidas de alta confianza (> 0.85) con numero entero estricto y vistaPreviaLista === true', () => {
    const res = normalizarLecturasEscaner({
      lecturas: [
        { numero: 1, palo: 'espada', confianza: 0.96 },
        { numero: 7, palo: 'oro', confianza: 0.91 },
        { numero: 5, palo: 'copa', confianza: 0.86 },
      ],
    });

    assert.equal(res.candidatos.length, 3);
    assert.equal(res.descartadasInvalidas, 0);
    assert.equal(res.duplicadosColapsados, 0);
    assert.equal(res.excedeTresCartas, false);
    assert.equal(res.esCapturaParcial, false);
    assert.equal(res.requiereConfirmacionExplicita, false);
    assert.equal(res.vistaPreviaLista, true);
    assert.deepEqual(res.motivosGlobales, []);
    assert.equal(Object.isFrozen(res), true);

    for (const c of res.candidatos) {
      assert.equal(typeof c.cartaInput.numero, 'number');
      assert.equal(Number.isInteger(c.cartaInput.numero), true);
      assert.equal(c.requiereRevision, false);
      assert.equal(c.seleccionada, true);
      assert.equal(Object.isFrozen(c), true);
    }
  });

  it('rechaza 8, 9, 0, 13, comodines, palos inválidos y strings numéricos contra MAZO_40', () => {
    const res = normalizarLecturasEscaner({
      lecturas: [
        { numero: 8, palo: 'oro', confianza: 0.99 },
        { numero: 9, palo: 'copa', confianza: 0.99 },
        { numero: 0, palo: 'espada', confianza: 0.99 },
        { numero: 13, palo: 'basto', confianza: 0.99 },
        { numero: '7', palo: 'oro', confianza: 0.99 },
        { numero: 1, palo: 'comodin', confianza: 0.99 },
        { numero: 1, palo: 'espada', confianza: 0.95 },
      ],
    });

    assert.equal(res.candidatos.length, 1);
    assert.equal(res.candidatos[0].carta.id, '1-espada');
    assert.equal(res.descartadasInvalidas, 6);
    assert.equal(res.esCapturaParcial, true);
    assert.equal(res.requiereConfirmacionExplicita, true);
    assert.equal(res.vistaPreviaLista, false);
    assert.ok(res.motivosGlobales.includes('lecturas-invalidas-descartadas'));
    assert.ok(res.motivosGlobales.includes('captura-parcial'));
  });

  it('bloquea avance automático ante confianza ausente, NaN, fuera de rango, === 0.85 o < 0.85', () => {
    const res = normalizarLecturasEscaner({
      lecturas: [
        { numero: 1, palo: 'espada', confianza: 0.85 }, // exactamente en el umbral -> baja
        { numero: 7, palo: 'oro', confianza: 0.84 }, // por debajo -> baja
        { numero: 5, palo: 'copa' }, // ausente -> confianza-ausente
      ],
    });

    assert.equal(res.candidatos.length, 3);
    assert.equal(res.requiereConfirmacionExplicita, true);
    assert.equal(res.vistaPreviaLista, false);
    assert.deepEqual(res.candidatos[0].motivos, ['confianza-baja']);
    assert.deepEqual(res.candidatos[1].motivos, ['confianza-baja']);
    assert.deepEqual(res.candidatos[2].motivos, ['confianza-ausente']);
    assert.equal(res.candidatos[2].confianza, null);

    const resRangoInvalido = normalizarLecturasEscaner({
      lecturas: [
        { numero: 1, palo: 'basto', confianza: Number.NaN },
        { numero: 2, palo: 'basto', confianza: -0.2 },
        { numero: 3, palo: 'basto', confianza: 1.5 },
      ],
    });

    for (const c of resRangoInvalido.candidatos) {
      assert.equal(c.confianza, null);
      assert.equal(c.requiereRevision, true);
      assert.ok(c.motivos.includes('confianza-ausente'));
    }
  });

  it('detecta ambigüedad por alternativas válidas y filtra alternativas fuera de MAZO_40', () => {
    const res = normalizarLecturasEscaner({
      lecturas: [
        {
          numero: 1,
          palo: 'espada',
          confianza: 0.92,
          alternativas: [
            { numero: 7, palo: 'espada', confianza: 0.82 },
            { numero: 8, palo: 'espada', confianza: 0.88 }, // inválida -> debe descartarse
            { numero: 1, palo: 'espada', confianza: 0.9 }, // igual a principal -> descartar
          ],
        },
        { numero: 7, palo: 'oro', confianza: 0.95 },
        { numero: 5, palo: 'copa', confianza: 0.94 },
      ],
    });

    assert.equal(res.requiereConfirmacionExplicita, true);
    assert.equal(res.vistaPreviaLista, false);
    assert.equal(res.candidatos[0].esAmbigua, true);
    assert.equal(res.candidatos[0].requiereRevision, true);
    assert.equal(res.candidatos[0].alternativasValidas.length, 1);
    assert.equal(res.candidatos[0].alternativasValidas[0].carta.id, '7-espada');
    assert.ok(res.motivosGlobales.includes('ambiguedad-candidatos'));
  });

  it('colapsa duplicados conservando mayor confianza y exige confirmación explícita', () => {
    const res = normalizarLecturasEscaner({
      lecturas: [
        { numero: 7, palo: 'espada', confianza: 0.72 },
        { numero: 7, palo: 'espada', confianza: 0.94 },
        { numero: 1, palo: 'oro', confianza: 0.95 },
        { numero: 3, palo: 'copa', confianza: 0.96 },
      ],
    });

    assert.equal(res.candidatos.length, 3);
    assert.equal(res.duplicadosColapsados, 1);
    assert.equal(res.candidatos[0].carta.id, '7-espada');
    assert.equal(res.candidatos[0].confianza, 0.94);
    assert.equal(res.candidatos[0].requiereRevision, true);
    assert.ok(res.candidatos[0].motivos.includes('duplicado-detectado'));
    assert.equal(res.requiereConfirmacionExplicita, true);
    assert.equal(res.vistaPreviaLista, false);
  });

  it('ante > 3 cartas válidas únicas no descarta silenciosamente y deja todas con seleccionada: false', () => {
    const res = normalizarLecturasEscaner({
      lecturas: [
        { numero: 1, palo: 'espada', confianza: 0.96 },
        { numero: 7, palo: 'oro', confianza: 0.95 },
        { numero: 5, palo: 'copa', confianza: 0.94 },
        { numero: 3, palo: 'basto', confianza: 0.93 },
      ],
    });

    assert.equal(res.candidatos.length, 4);
    assert.equal(res.excedeTresCartas, true);
    assert.equal(res.esCapturaParcial, false);
    assert.equal(res.requiereConfirmacionExplicita, true);
    assert.equal(res.vistaPreviaLista, false);
    assert.ok(res.motivosGlobales.includes('mas-de-tres-cartas'));
    assert.ok(res.candidatos.every((c) => c.seleccionada === false));
  });

  it('maneja captura parcial (0, 1 o 2 cartas válidas) y sanitiza textos XSS', () => {
    const res0 = normalizarLecturasEscaner({
      lecturas: [],
      advertencia: '<img src=x onerror=alert(1)> Poca luz',
    });
    assert.equal(res0.candidatos.length, 0);
    assert.equal(res0.esCapturaParcial, true);
    assert.equal(res0.requiereConfirmacionExplicita, true);
    assert.doesNotMatch(res0.advertencia ?? '', /[<>"'`]/);

    const res2 = normalizarLecturasEscaner({
      lecturas: [
        { numero: 1, palo: 'espada', confianza: 0.95, textoCrudo: '<script>alert(1)</script>1E' },
        { numero: 7, palo: 'oro', confianza: 0.93 },
      ],
    });
    assert.equal(res2.candidatos.length, 2);
    assert.equal(res2.esCapturaParcial, true);
    assert.doesNotMatch(res2.candidatos[0].textoCrudo ?? '', /[<>"'`]/);

    const fallback = extraerCartasParaFallback(res2.candidatos);
    assert.equal(fallback.length, 2);
    assert.deepEqual(fallback, [
      { numero: 1, palo: 'espada' },
      { numero: 7, palo: 'oro' },
    ]);
  });

  it('extraerCartasParaFallback limita defensivamente a 0..2 cartas válidas únicas priorizando seleccionadas', () => {
    const res4 = normalizarLecturasEscaner({
      lecturas: [
        { numero: 1, palo: 'espada', confianza: 0.96 },
        { numero: 7, palo: 'oro', confianza: 0.95 },
        { numero: 5, palo: 'copa', confianza: 0.94 },
        { numero: 3, palo: 'basto', confianza: 0.93 },
      ],
    });

    const fallback = extraerCartasParaFallback(res4.candidatos);
    assert.equal(fallback.length, 2);
    assert.deepEqual(fallback, [
      { numero: 1, palo: 'espada' },
      { numero: 7, palo: 'oro' },
    ]);
  });
});
