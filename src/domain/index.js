/**
 * @module domain
 * Punto de entrada unificado del núcleo puro de dominio y anotador de POVtruco (Fase 1).
 * Sin dependencias de DOM, CSS ni frameworks.
 */

export {
  PALOS,
  NUMEROS_VALIDOS,
  MAZO_40,
  crearMazo,
  esPaloValido,
  esNumeroValido,
  obtenerCarta,
  normalizarCarta,
} from './deck.js';

export {
  obtenerPesoCarta,
  compararCartas,
  consultarAQueMata,
} from './hierarchy.js';

export {
  obtenerValorEnvidoCarta,
  calcularEnvido,
} from './envido.js';

export {
  validarMano,
  crearMano,
  evaluarMano,
} from './hand.js';

export {
  PUNTAJE_MINIMO,
  PUNTAJE_LIMITE_MALAS,
  PUNTAJE_INICIO_BUENAS,
  PUNTAJE_MAXIMO,
  EQUIPOS,
  clasificarZona,
  crearAnotador,
  sumarPuntos,
  restarPuntos,
  deshacer,
  reiniciarAnotador,
} from './scoreboard.js';

export {
  sanitizarTextoSeguro,
  serializarMano,
  deserializarMano,
  serializarAnotador,
  deserializarAnotador,
  cargarDesdeStorage,
  guardarEnStorage,
} from './storage.js';
