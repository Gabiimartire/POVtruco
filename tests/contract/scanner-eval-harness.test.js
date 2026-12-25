import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { MAZO_40, normalizarCarta } from '../../src/domain/index.js';
import { normalizarLecturasEscaner } from '../../src/adapters/scanner-normalizer.js';
import { crearMotorOcrLocal } from '../../src/adapters/local-ocr-engine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURES_DIR = path.resolve(__dirname, '..', 'fixtures', 'scanner');
const LABELS_EXAMPLE_PATH = path.join(FIXTURES_DIR, 'labels.example.json');
const LABELS_PATH = path.join(FIXTURES_DIR, 'labels.json');

const SPLITS_VALIDOS = Object.freeze(new Set(['train', 'val', 'test_ood']));

/**
 * Carga y valida un manifest JSON de evaluación offline del escáner.
 * Valida esquema de cada muestra y verifica cada carta esperada contra la baraja SSOT de 40 cartas.
 * @param {string} manifestPath
 */
export async function cargarManifestEscaner(manifestPath = LABELS_EXAMPLE_PATH) {
  const contenido = await fs.readFile(manifestPath, 'utf8');
  const datos = JSON.parse(contenido);

  if (!Array.isArray(datos) || datos.length === 0) {
    throw new Error('El manifest de evaluación debe ser un arreglo JSON no vacío.');
  }

  return datos.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`Entrada #${idx} inválida: debe ser un objeto.`);
    }
    if (typeof item.archivo !== 'string' || item.archivo.trim().length === 0) {
      throw new Error(`Entrada #${idx}: "archivo" debe ser un string no vacío.`);
    }
    if (typeof item.mazo !== 'string' || item.mazo.trim().length === 0) {
      throw new Error(`Entrada #${idx}: "mazo" debe ser un string no vacío.`);
    }
    if (!SPLITS_VALIDOS.has(item.split)) {
      throw new Error(
        `Entrada #${idx}: "split" inválido (${String(item.split)}). Esperado: train | val | test_ood.`
      );
    }
    if (!Array.isArray(item.cartasEsperadas)) {
      throw new Error(`Entrada #${idx}: "cartasEsperadas" debe ser un arreglo.`);
    }
    if (typeof item.tienePinta !== 'boolean') {
      throw new Error(`Entrada #${idx}: "tienePinta" debe ser booleano.`);
    }
    if (typeof item.notas !== 'string') {
      throw new Error(`Entrada #${idx}: "notas" debe ser string.`);
    }

    const idsVistos = new Set();
    const cartasEsperadas = item.cartasEsperadas.map((carta, cIdx) => {
      if (!carta || typeof carta !== 'object') {
        throw new Error(`Entrada #${idx}, carta #${cIdx}: formato inválido.`);
      }
      const canonica = normalizarCarta({ numero: carta.valor, palo: carta.palo });
      if (idsVistos.has(canonica.id)) {
        throw new Error(
          `Entrada #${idx}: carta duplicada en cartasEsperadas (${canonica.id}).`
        );
      }
      idsVistos.add(canonica.id);
      return Object.freeze({
        valor: canonica.numero,
        palo: canonica.palo,
        id: canonica.id,
      });
    });

    return Object.freeze({
      archivo: item.archivo,
      mazo: item.mazo,
      split: item.split,
      cartasEsperadas: Object.freeze(cartasEsperadas),
      tienePinta: item.tienePinta,
      notas: item.notas,
    });
  });
}

/**
 * Verifica el split estricto por mazo:
 * - Ningún mazo de `test_ood` puede aparecer en `train`.
 * - También informa si algún mazo de `test_ood` aparece en `val`.
 * @param {readonly { mazo: string, split: string }[]} muestras
 */
export function validarSplitPorMazo(muestras) {
  const mazosPorSplit = {
    train: new Set(),
    val: new Set(),
    test_ood: new Set(),
  };

  for (const muestra of muestras) {
    if (mazosPorSplit[muestra.split]) {
      mazosPorSplit[muestra.split].add(muestra.mazo);
    }
  }

  const fugasTrainTestOod = [...mazosPorSplit.test_ood].filter((m) =>
    mazosPorSplit.train.has(m)
  );
  const fugasValTestOod = [...mazosPorSplit.test_ood].filter((m) =>
    mazosPorSplit.val.has(m)
  );

  return Object.freeze({
    valido: fugasTrainTestOod.length === 0,
    validoEstrictoConVal: fugasTrainTestOod.length === 0 && fugasValTestOod.length === 0,
    fugasTrainTestOod: Object.freeze(fugasTrainTestOod),
    fugasValTestOod: Object.freeze(fugasValTestOod),
    mazosPorSplit: Object.freeze({
      train: Object.freeze([...mazosPorSplit.train]),
      val: Object.freeze([...mazosPorSplit.val]),
      test_ood: Object.freeze([...mazosPorSplit.test_ood]),
    }),
  });
}

/**
 * Calcula el emparejamiento por carta entre predicciones aceptadas y cartas esperadas.
 * - Aciertos de carta completa: intersección exacta por `id` (`numero-palo`).
 * - Aciertos de valor / palo: sobre las cartas restantes se computa correspondencia multiconjunto
 *   para separar errores de valor vs. errores de palo.
 * @param {readonly { valor: number, palo: string, id: string }[]} esperadas
 * @param {readonly { numero: number, palo: string, id: string }[]} predichas
 */
function compararCartasMuestra(esperadas, predichas) {
  const esperadasPorId = new Map(esperadas.map((c) => [c.id, c]));
  const predichasRestantes = [];
  const esperadasRestantes = new Map(esperadasPorId);

  let aciertosCartaCompleta = 0;
  let aciertosValor = 0;
  let aciertosPalo = 0;

  for (const pred of predichas) {
    if (esperadasRestantes.has(pred.id)) {
      aciertosCartaCompleta += 1;
      aciertosValor += 1;
      aciertosPalo += 1;
      esperadasRestantes.delete(pred.id);
    } else {
      predichasRestantes.push(pred);
    }
  }

  const valoresDisponibles = new Map();
  const palosDisponibles = new Map();
  for (const esp of esperadasRestantes.values()) {
    valoresDisponibles.set(esp.valor, (valoresDisponibles.get(esp.valor) ?? 0) + 1);
    palosDisponibles.set(esp.palo, (palosDisponibles.get(esp.palo) ?? 0) + 1);
  }

  for (const pred of predichasRestantes) {
    const countValor = valoresDisponibles.get(pred.numero) ?? 0;
    if (countValor > 0) {
      aciertosValor += 1;
      valoresDisponibles.set(pred.numero, countValor - 1);
    }
    const countPalo = palosDisponibles.get(pred.palo) ?? 0;
    if (countPalo > 0) {
      aciertosPalo += 1;
      palosDisponibles.set(pred.palo, countPalo - 1);
    }
  }

  const falsosPositivos = predichasRestantes.length;

  return {
    aciertosCartaCompleta,
    aciertosValor,
    aciertosPalo,
    falsosPositivos,
  };
}

/**
 * Evalúa un conjunto de muestras contra resultados crudos del motor (`ResultadoOcrCrudo`)
 * pasando por la misma normalización SSOT y política conservadora de `scanner-normalizer.js`.
 *
 * Reporta:
 * - Exactitud por carta (`exactitudCarta`, `exactitudValor`, `exactitudPalo`) sobre cartas esperadas.
 * - Tasa de abstención (`tasaAbstencionMuestras` y `tasaAbstencionCartas`).
 * - Falsos positivos aceptados automáticamente (`falsosPositivosAceptados` y `tasaFalsosPositivosAceptados`).
 *
 * @param {readonly {
 *   archivo: string,
 *   mazo: string,
 *   split: string,
 *   cartasEsperadas: readonly { valor: number, palo: string, id: string }[]
 * }[]} muestras
 * @param {(muestra: any) => Promise<unknown> | unknown} evaluarMuestra
 * @param {{ umbralConfianza?: number, margenAmbiguedad?: number }} [opcionesNormalizador]
 */
export async function evaluarPrediccionesEscaner(
  muestras,
  evaluarMuestra,
  opcionesNormalizador = {}
) {
  function crearAcumulador() {
    return {
      totalMuestras: 0,
      muestrasAceptadas: 0,
      muestrasAbstenidas: 0,
      totalCartasEsperadas: 0,
      cartasAceptadas: 0,
      cartasAbstenidas: 0,
      aciertosCartaCompleta: 0,
      aciertosValor: 0,
      aciertosPalo: 0,
      falsosPositivosAceptados: 0,
    };
  }

  function resumir(acc) {
    const exactitudCarta =
      acc.totalCartasEsperadas > 0 ? acc.aciertosCartaCompleta / acc.totalCartasEsperadas : 0;
    const exactitudValor =
      acc.totalCartasEsperadas > 0 ? acc.aciertosValor / acc.totalCartasEsperadas : 0;
    const exactitudPalo =
      acc.totalCartasEsperadas > 0 ? acc.aciertosPalo / acc.totalCartasEsperadas : 0;
    const tasaAbstencionMuestras =
      acc.totalMuestras > 0 ? acc.muestrasAbstenidas / acc.totalMuestras : 0;
    const tasaAbstencionCartas =
      acc.totalCartasEsperadas > 0
        ? Math.min(1, acc.cartasAbstenidas / acc.totalCartasEsperadas)
        : 0;
    const tasaFalsosPositivosAceptados =
      acc.cartasAceptadas > 0 ? acc.falsosPositivosAceptados / acc.cartasAceptadas : 0;

    return Object.freeze({
      totalMuestras: acc.totalMuestras,
      muestrasAceptadas: acc.muestrasAceptadas,
      muestrasAbstenidas: acc.muestrasAbstenidas,
      totalCartasEsperadas: acc.totalCartasEsperadas,
      cartasAceptadas: acc.cartasAceptadas,
      cartasAbstenidas: acc.cartasAbstenidas,
      aciertosCartaCompleta: acc.aciertosCartaCompleta,
      aciertosValor: acc.aciertosValor,
      aciertosPalo: acc.aciertosPalo,
      exactitudCarta: Number(exactitudCarta.toFixed(4)),
      exactitudValor: Number(exactitudValor.toFixed(4)),
      exactitudPalo: Number(exactitudPalo.toFixed(4)),
      tasaAbstencionMuestras: Number(tasaAbstencionMuestras.toFixed(4)),
      tasaAbstencionCartas: Number(tasaAbstencionCartas.toFixed(4)),
      falsosPositivosAceptados: acc.falsosPositivosAceptados,
      tasaFalsosPositivosAceptados: Number(tasaFalsosPositivosAceptados.toFixed(4)),
    });
  }

  const globalAcc = crearAcumulador();
  const porSplitAcc = {
    train: crearAcumulador(),
    val: crearAcumulador(),
    test_ood: crearAcumulador(),
  };

  for (const muestra of muestras) {
    const crudo = await evaluarMuestra(muestra);
    const normalizado = normalizarLecturasEscaner(crudo, opcionesNormalizador);

    // Una muestra solo se considera aceptada automáticamente cuando vistaPreviaLista === true
    // (3 cartas válidas únicas, sin baja confianza, sin ambigüedad ni duplicados).
    const aceptadaAutomaticamente = normalizado.vistaPreviaLista;
    const cartasAceptadasLista = aceptadaAutomaticamente
      ? normalizado.candidatos.map((c) => ({
          numero: c.carta.numero,
          palo: c.carta.palo,
          id: c.carta.id,
        }))
      : [];

    const comparacion = compararCartasMuestra(muestra.cartasEsperadas, cartasAceptadasLista);
    const cartasEsperadasCount = muestra.cartasEsperadas.length;
    const cartasAbstenidasMuestra = aceptadaAutomaticamente ? 0 : cartasEsperadasCount;

    const destinos = [globalAcc];
    if (porSplitAcc[muestra.split]) {
      destinos.push(porSplitAcc[muestra.split]);
    }

    for (const acc of destinos) {
      acc.totalMuestras += 1;
      if (aceptadaAutomaticamente) {
        acc.muestrasAceptadas += 1;
      } else {
        acc.muestrasAbstenidas += 1;
      }
      acc.totalCartasEsperadas += cartasEsperadasCount;
      acc.cartasAceptadas += cartasAceptadasLista.length;
      acc.cartasAbstenidas += cartasAbstenidasMuestra;
      acc.aciertosCartaCompleta += comparacion.aciertosCartaCompleta;
      acc.aciertosValor += comparacion.aciertosValor;
      acc.aciertosPalo += comparacion.aciertosPalo;
      acc.falsosPositivosAceptados += comparacion.falsosPositivos;
    }
  }

  return Object.freeze({
    global: resumir(globalAcc),
    porSplit: Object.freeze({
      train: resumir(porSplitAcc.train),
      val: resumir(porSplitAcc.val),
      test_ood: resumir(porSplitAcc.test_ood),
    }),
  });
}

describe('Arnés de evaluación offline por mazo (tests/fixtures/scanner/)', () => {
  it('carga labels.example.json, valida esquema y verifica cartas esperadas contra MAZO_40', async () => {
    const muestras = await cargarManifestEscaner(LABELS_EXAMPLE_PATH);
    assert.ok(muestras.length >= 3, 'El manifest de ejemplo debe incluir muestras de referencia');

    const splitsPresentes = new Set(muestras.map((m) => m.split));
    assert.equal(splitsPresentes.has('train'), true);
    assert.equal(splitsPresentes.has('val'), true);
    assert.equal(splitsPresentes.has('test_ood'), true);

    // Debe incluir al menos una muestra parcial (1-2 cartas) y muestras con/sin pinta
    assert.equal(
      muestras.some((m) => m.cartasEsperadas.length >= 1 && m.cartasEsperadas.length <= 2),
      true
    );
    assert.equal(muestras.some((m) => m.tienePinta === true), true);
    assert.equal(muestras.some((m) => m.tienePinta === false), true);
  });

  it('verifica split estricto por mazo en labels.example.json y rechaza fugas entre train y test_ood', async () => {
    const muestras = await cargarManifestEscaner(LABELS_EXAMPLE_PATH);
    const verificacion = validarSplitPorMazo(muestras);

    assert.equal(verificacion.valido, true);
    assert.equal(verificacion.validoEstrictoConVal, true);
    assert.deepEqual(verificacion.fugasTrainTestOod, []);
    assert.deepEqual(verificacion.fugasValTestOod, []);
    assert.ok(verificacion.mazosPorSplit.test_ood.length >= 1);

    // Escenario negativo: mismo mazo en train y test_ood debe fallar la verificación
    const conFuga = validarSplitPorMazo([
      { mazo: 'mazo-a', split: 'train' },
      { mazo: 'mazo-a', split: 'test_ood' },
      { mazo: 'mazo-b', split: 'val' },
    ]);
    assert.equal(conFuga.valido, false);
    assert.deepEqual(conFuga.fugasTrainTestOod, ['mazo-a']);
  });

  it('reporta exactitud por carta (valor/palo), tasa de abstención y falsos positivos aceptados', async () => {
    const muestras = await cargarManifestEscaner(LABELS_EXAMPLE_PATH);

    // 1) Motor perfecto sobre manos completas de 3 cartas y abstención en manos parciales (< 3)
    const reportePerfecto = await evaluarPrediccionesEscaner(muestras, (muestra) => ({
      lecturas: muestra.cartasEsperadas.map((c) => ({
        numero: c.valor,
        palo: c.palo,
        confianza: 0.96,
      })),
    }));

    assert.equal(reportePerfecto.global.falsosPositivosAceptados, 0);
    assert.equal(reportePerfecto.global.tasaFalsosPositivosAceptados, 0);
    // Las manos parciales (1-2 cartas) deben abstenerse automáticamente
    const manosParciales = muestras.filter((m) => m.cartasEsperadas.length < 3).length;
    assert.equal(reportePerfecto.global.muestrasAbstenidas, manosParciales);
    assert.equal(reportePerfecto.global.muestrasAceptadas, muestras.length - manosParciales);
    assert.ok(reportePerfecto.global.exactitudCarta > 0);
    assert.equal(reportePerfecto.global.exactitudValor, reportePerfecto.global.exactitudCarta);
    assert.equal(reportePerfecto.global.exactitudPalo, reportePerfecto.global.exactitudCarta);

    // 2) Motor con error confiado en palo (falso positivo aceptado): debe detectarse y separar valor vs palo
    const muestraTresCartas = muestras.filter((m) => m.cartasEsperadas.length === 3).slice(0, 1);
    const reporteErrorPalo = await evaluarPrediccionesEscaner(muestraTresCartas, (muestra) => ({
      lecturas: muestra.cartasEsperadas.map((c, idx) => ({
        numero: c.valor,
        palo: idx === 0 ? (c.palo === 'oro' ? 'copa' : 'oro') : c.palo,
        confianza: 0.95,
      })),
    }));

    assert.equal(reporteErrorPalo.global.muestrasAceptadas, 1);
    assert.equal(reporteErrorPalo.global.falsosPositivosAceptados, 1);
    assert.equal(reporteErrorPalo.global.exactitudValor, 1);
    assert.equal(reporteErrorPalo.global.exactitudPalo, Number((2 / 3).toFixed(4)));
    assert.equal(reporteErrorPalo.global.exactitudCarta, Number((2 / 3).toFixed(4)));
  });

  it('mide la línea base actual (local-ocr-engine.js) garantizando 0 falsos positivos aceptados', async () => {
    const muestras = await cargarManifestEscaner(LABELS_EXAMPLE_PATH);
    const motorLocal = crearMotorOcrLocal();

    // Cuadro sintético vacío/oscuro como baseline offline sin fotos reales cargadas aún
    const cuadroDummy = Object.freeze({
      width: 32,
      height: 24,
      data: new Uint8ClampedArray(32 * 24 * 4),
    });

    const reporteBaseline = await evaluarPrediccionesEscaner(muestras, () =>
      motorLocal.reconocerCuadro(cuadroDummy)
    );

    assert.equal(reporteBaseline.global.totalMuestras, muestras.length);
    assert.equal(reporteBaseline.global.tasaAbstencionMuestras, 1);
    assert.equal(reporteBaseline.global.falsosPositivosAceptados, 0);
    assert.equal(reporteBaseline.porSplit.test_ood.falsosPositivosAceptados, 0);
  });

  it('valida labels.json local (cuando existe): cobertura 40/40 de MAZO_40, archivos existentes y sin fuga de mazos', async (t) => {
    try {
      await fs.access(LABELS_PATH);
    } catch {
      t.skip('labels.json local no presente');
      return;
    }

    const muestras = await cargarManifestEscaner(LABELS_PATH);
    assert.ok(muestras.length >= MAZO_40.length, 'El manifest base debe cubrir las 40 cartas');

    // Verificar que cada archivo referenciado exista en disco
    for (const muestra of muestras) {
      const rutaCompleta = path.join(FIXTURES_DIR, muestra.archivo);
      await fs.access(rutaCompleta);
    }

    // Verificar split estricto por mazo sin fuga entre train/val y test_ood
    const verificacionSplit = validarSplitPorMazo(muestras);
    assert.equal(verificacionSplit.valido, true);
    assert.equal(verificacionSplit.validoEstrictoConVal, true);
    assert.deepEqual(verificacionSplit.fugasTrainTestOod, []);
    assert.deepEqual(verificacionSplit.fugasValTestOod, []);

    // Verificar cobertura completa de MAZO_40 (0 cartas faltantes)
    const idsPresentes = new Set(
      muestras.flatMap((m) => m.cartasEsperadas.map((c) => c.id))
    );
    const faltantes = MAZO_40.filter((c) => !idsPresentes.has(c.id));
    assert.deepEqual(faltantes, [], 'No deben faltar cartas de MAZO_40 en labels.json');
  });
});
