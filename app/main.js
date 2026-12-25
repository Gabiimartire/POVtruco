/**
 * Punto de entrada SPA de POVtruco (Fase 2).
 * ES Modules nativos, sin variables globales, sin CDNs y sin innerHTML.
 */

import { mountMesaApp } from '../src/ui/app.js';

const root = document.getElementById('app-root');
if (root) {
  mountMesaApp(root);
}
