# ADR 0003: Estrategia de Motor OCR Local Liviano, Puerto Intercambiable y Fallback Manual

- **Estado**: Aceptado (enmendado el 2026-12-25; reversible)
- **Fecha**: 2026-12-25
- **Especificación asociada**: `specs/003-escaner-cartas/spec.md`
- **ADRs relacionados**:
  - `docs/decisions/0001-dominio-puro-esm-y-node-test.md`
  - `docs/decisions/0002-astro-isla-vs-spa.md`
- **Principios constitucionales**: Principios I, II, III, IV, V, VI, VII y VIII (`.specify/memory/constitution.md`)

## Contexto

La Fase 3 (`003-escaner-cartas`) incorpora un escáner de cartas por cámara/OCR como segundo adaptador de entrada de mano (`HandInputAdapter`) que produce `CartaInput[]` validada contra la baraja española SSOT de 40 cartas (`src/domain/index.js`) e ingresa al flujo existente vía `MesaStore.aplicarEntradaMano(resultado)`.

Las restricciones constitucionales y de especificación imponen condiciones estrictas para elegir la estrategia de reconocimiento óptico:

1. **Privacidad local estricta (Principio VI, FR-008)**: Prohibido enviar frames de video, capturas de cámara o datos de la mano a servidores externos, APIs en la nube o servicios de telemetría.
2. **Núcleo liviano y YAGNI (Principios II y III, FR-010)**: `src/domain/` permanece intacto y libre de dependencias; la aplicación debe seguir operando con `0` dependencias pesadas en el núcleo, sin paso de build obligatorio y con carga ágil en teléfonos móviles en una mesa real de Truco.
3. **Exactitud determinista y confirmación explícita (Principios I y IV, FR-002 a FR-006)**: Las cartas españolas presentan variabilidad real (iluminación, reflejos, desgaste, tipografías de distintas fábricas). Ninguna lectura incierta, ambigua, parcial (`0–2`), excedida (`> 3`), duplicada o fuera de la baraja oficial (`8`, `9`, comodines) puede avanzar automáticamente a evaluación.
4. **Testabilidad determinista en `node:test` (Principio V, FR-013)**: Toda la lógica de normalización, validación SSOT, políticas de confirmación, manejo de errores de cámara y liberación de `MediaStream` debe probarse de forma automatizada en Node.js sin navegador ni cámara física.

## Opciones Evaluadas

### Opción A: API de Visión / OCR Remota en la Nube (Google Cloud Vision, OpenAI Vision, AWS Rekognition)

- **Descripción**: Capturar un frame de cámara y enviarlo por HTTPS a un servicio externo para identificar número y palo de las cartas.
- **Ventajas**: Alta precisión en condiciones variables de iluminación y perspectiva.
- **Desventajas**:
  - **Viola directamente el Principio VI y FR-008**: Envía imágenes del usuario a terceros.
  - Exige backend/proxy para proteger credenciales, conectividad permanente y añade latencia/costos por partida.
- **Veredicto**: **Rechazada**.

### Opción B: Motor OCR / ML Pesado en Cliente (`tesseract.js`, `opencv.js` o `tensorflow.js` como dependencia directa)

- **Descripción**: Integrar `tesseract.js` (WASM + `spa.traineddata` ~12–20 MB) u `opencv.js` (~8 MB) en el runtime inicial o vía CDN externo.
- **Ventajas**: Reconocimiento genérico de caracteres ya entrenado para texto impreso.
- **Desventajas**:
  - **Peso excesivo en móvil (Principio II y IV)**: Descargar 10–20 MB de WASM/modelos en datos móviles retrasa el uso inmediato en la mesa.
  - **Tensión con Principio VI**: Cargar modelos desde CDNs externos exige gestión de SRI y disponibilidad de terceros; empaquetarlos localmente infla el repositorio.
  - **Desajuste de dominio**: Un OCR de texto general no reconoce nativamente los palos gráficos de la baraja española (`oro`, `copa`, `espada`, `basto`) sin heurísticas de color/forma adicionales.
- **Veredicto**: **Rechazada como motor por defecto en Fase 3** (puede evaluarse en el futuro como proveedor opcional con carga diferida y artefactos locales versionados mediante un ADR propio, sin cambiar los adaptadores ni la UI).

### Opción C: Puerto Desacoplado `OcrEnginePort` + Analizador Local Liviano en Canvas 2D (Cero Dependencias) + Confirmación Explícita y Fallback Manual en 1 Toque — **Elegida**

- **Descripción**:
  1. Definir un puerto mínimo e inyectable **`OcrEnginePort`** (`reconocerCuadro(cuadro, opciones) → Promise<ResultadoOcrCrudo>`) completamente desacoplado de `src/domain/`, `MesaStore` y la vista.
  2. Implementar como motor por defecto un **analizador local liviano en ESM nativo (`src/adapters/local-ocr-engine.js`)** basado exclusivamente en APIs estándar del navegador (`CanvasRenderingContext2D` / `ImageData`), sin dependencias externas ni WASM pesado:
     - Extrae regiones candidatas en el encuadre local (`ImageData` en memoria; nunca abandona el dispositivo).
     - Aplica preprocesamiento liviano (escala de grises, umbralización adaptativa, segmentación de esquinas de cartas y extracción de rasgos de número `1`–`7`/`10`–`12` y color/silueta de palo `oro`/`copa`/`espada`/`basto`).
     - Devuelve `LecturaCrudaCarta[]` con puntaje de `confianza` (`0..1`) y lista de `candidatosAlternativos` cuando exista ambigüedad visual (ej. `1` vs `7`, `copa` vs `oro`).
     - Si el cuadro tiene baja calidad, reflejos o no alcanza certeza suficiente, reporta confianza baja o detección parcial (`0`–`2`) para que la política de confirmación explícita y el fallback manual en 1 toque tomen el control sin bloquear al jugador.
  3. Permitir inyectar cualquier otro motor compatible con `OcrEnginePort` (por ejemplo, un mock determinista en `node:test`, o un futuro worker local opcional) mediante inyección de dependencias en `crearAdaptadorEscaner({ camera, ocrEngine, ... })`.

- **Ventajas**:
  - **Cero dependencias externas y cero build (Principios II y III)**: `package.json` conserva 0 dependencias; arranque instantáneo en móvil.
  - **100% privacidad local (Principio VI)**: Todo el procesamiento ocurre sobre `ImageData` en memoria del navegador; cero peticiones de red, cero CDNs, cero telemetría.
  - **Seguridad y exactitud garantizadas por diseño (Principio I)**: Toda salida cruda pasa por normalización estricta contra `MAZO_40` (`src/domain/index.js`), umbral conservador (`0.85`), detección de ambigüedad/duplicados/`> 3` cartas y confirmación explícita del jugador.
  - **Testabilidad completa en `node:test` (Principio V)**: El analizador sobre `ImageData` sintético y el adaptador con `OcrEnginePort` inyectado corren en milisegundos en Node.js.
  - **Reversibilidad total**: Mejorar el motor en el futuro (ej. añadir un modelo local compacto en Web Worker) solo reemplaza la implementación de `OcrEnginePort` sin tocar `src/domain/`, `MesaStore`, `ScannerHandAdapter` ni las vistas.

- **Desventajas / Compromisos**:
  - Un analizador heurístico liviano en Canvas 2D tendrá menor tasa de acierto automático en condiciones difíciles (poca luz, cartas inclinadas o gastadas) que un modelo neuronal pesado.
  - **Mitigación explícita**: Se diseña desde el primer día con (a) guías visuales de encuadre en pantalla, (b) umbral conservador `0.85` con confirmación explícita y selección rápida de candidatos alternativos, y (c) botón persistente de **fallback manual en 1 toque** que libera la cámara de inmediato y precarga las `0–2` cartas válidas ya reconocidas.

## Matriz Comparativa

| Criterio Constitucional | Opción A: Cloud Vision API | Opción B: `tesseract.js` / `opencv.js` | Opción C: `OcrEnginePort` + Canvas 2D Local (Elegida) |
|---|---|---|---|
| **Privacidad local (Principio VI)** | No cumple (envía frames) | Cumple (si se aloja local) | **Cumple 100%** (`0` red, `0` externos) |
| **Núcleo liviano / YAGNI (Principio II)** | Media (requiere backend) | Baja (10–20 MB WASM/datos) | **Alta** (`0` dependencias, `< 20 KB` JS) |
| **Latencia de carga en móvil (Principio IV)** | Depende de red | Baja (descarga inicial pesada) | **Inmediata** |
| **Exactitud protegida por SSOT (Principio I)** | Requiere igual validación | Requiere igual validación | **Garantizada por validación SSOT + confirmación explícita** |
| **Testabilidad en `node:test` (Principio V)** | Baja (requiere mocks HTTP) | Media (WASM en Node) | **Muy alta** (ESM puro + inyección) |
| **Reversibilidad (Principio III/VIII)** | Media | Media | **Muy alta** (puerto `OcrEnginePort`) |

## Decisión

Se adopta la **Opción C**:

1. Introducir el puerto **`OcrEnginePort`** en la capa de adaptadores (`src/adapters/`), manteniendo `src/domain/` completamente intacto y sin dependencias externas en `package.json`.
2. Implementar **`src/adapters/local-ocr-engine.js`** como motor local por defecto sobre `ImageData` (Canvas 2D), procesando exclusivamente en memoria del dispositivo sin enviar frames ni telemetría a terceros.
3. Combinar el motor con **`src/adapters/scanner-hand-adapter.js`** (validación SSOT de 40 cartas, umbral conservador `0.85`, reglas de confirmación explícita para confianza baja, ambigüedad, `> 3` cartas, duplicados y captura parcial `0–2`) y **`src/adapters/camera-controller.js`** (permiso bajo acción explícita del usuario y liberación inmediata de `MediaStream` al confirmar, pasar a fallback manual, fallar o abandonar la vista).

## Consecuencias

### Positivas
- Cumple integralmente los Principios I–VIII sin añadir dependencias pesadas, bundlers ni CDNs.
- Garantiza que ninguna carta inválida, duplicada o incierta llegue jamás a `MesaStore.confirmarMano` ni a la vista de evaluación.
- Permite verificar todo el flujo mediante pruebas unitarias y de contrato rápidas y deterministas en `node:test`.

### Compromisos y Revisión Futura
- Si pruebas con usuarios reales en mesa muestran que el analizador Canvas 2D necesita mayor precisión bajo ángulos pronunciados, se podrá incorporar un segundo proveedor opcional de `OcrEnginePort` (por ejemplo un modelo local cuantizado en Web Worker con carga diferida y activos locales versionados) mediante una nueva especificación y ADR, sin romper contratos ni reglas existentes.

---

## Enmienda (2026-12-25): Reemplazo del Motor Interno detrás de `OcrEnginePort`, Pipeline Objetivo y Evaluación Offline por Mazo

### Motivación
La implementación inicial en `src/adapters/local-ocr-engine.js` utiliza un clasificador heurístico básico (densidad de tinta en esquina + promedio RGB) que sirve como línea base conservadora, pero resulta insuficiente para reconocer cartas españolas reales bajo variaciones de mazo, inclinación, reflejos e iluminación de mesa.

### Alcance del Reemplazo (Contratos Intactos)
- Se reemplaza **exclusivamente** el clasificador heurístico interno dentro de `src/adapters/local-ocr-engine.js`, detrás del puerto existente **`OcrEnginePort`**.
- Permanecen **intactos**:
  - `src/domain/` (baraja SSOT de 40 cartas, jerarquía, envido y validaciones).
  - `src/adapters/camera-controller.js` (permisos bajo acción explícita y liberación síncrona de `MediaStream`).
  - `src/adapters/scanner-normalizer.js` (normalización SSOT, umbral conservador y motivos de revisión).
  - `src/adapters/scanner-hand-adapter.js` y el contrato **`HandInputAdapter` → `MesaStore.aplicarEntradaMano`**.

### Nuevo Pipeline Objetivo (7 Etapas)
1. **Detección de cartas**: localizar regiones candidatas de naipes presentes en el cuadro (`0` a `N` cartas, soportando manos parciales de `1–2` cartas y excedentes `> 3`).
2. **Corrección de perspectiva**: rectificar cada carta detectada a una vista frontal normalizada para desacoplar la lectura de la inclinación o ángulo de cámara.
3. **Reconocimiento desacoplado de valor y palo**: clasificar de forma independiente el **valor** (`1`–`7`, `10`–`12`) y el **palo** (`oro`, `copa`, `espada`, `basto`), reportando confianzas y alternativas por separado antes de componer la lectura candidata.
4. **Detector opcional de "pinta"** *(señal auxiliar configurable)*: analizar las marcas/rayas laterales del marco junto al número características de muchas barajas españolas:
   - Si la pinta está **presente con alta confianza**, se utiliza como señal de alto peso para confirmar o desambiguar el palo.
   - Si la pinta **contradice** al clasificador visual de palo, la carta **baja obligatoriamente a revisión explícita** (nunca se acepta automáticamente).
   - Si la pinta **no está presente** (ej. barajas sin pinta, bordes gastados u ocluidos), **no penaliza ni bloquea** el reconocimiento visual.
5. **Validación contra baraja SSOT de 40 cartas**: toda lectura candidata se valida estrictamente contra `MAZO_40` (`src/domain/index.js`), descartando `8`, `9`, comodines o palos inválidos y colapsando duplicados.
6. **Confirmación multi-frame**: estabilizar lecturas consistentes a través de múltiples cuadros consecutivos antes de proponer una mano lista, reduciendo ruido por movimiento o reflejos transitorios.
7. **Corrección manual rápida**: mantener revisión explícita con selección de candidatos alternativos y fallback manual en 1 toque con precarga de `0–2` cartas válidas.

### Configuración Editable de la Tabla de Mapeo de la Pinta
La convención de cortes/rayas laterales ("pinta") puede variar según fabricante o edición de baraja española. Por ello, el mapeo de la pinta **no se hardcodea en `src/domain/`**, sino que se define como **configuración editable en la capa de adaptadores** (`local-ocr-engine.js` / opciones del motor), a validar empíricamente con fotos reales de los mazos de prueba antes de fijar valores por defecto:

| Palo (`MAZO_40`) | Patrón inicial de referencia *(editable, a validar con fotos reales)* | Comportamiento si coincide | Comportamiento si contradice |
|---|---|---|---|
| `oro` | `0` cortes / marco continuo (`sin-cortes`) | Refuerza palo con alto peso | Baja carta a revisión explícita |
| `copa` | `1` corte / interrupción (`un-corte`) | Refuerza palo con alto peso | Baja carta a revisión explícita |
| `espada` | `2` cortes / interrupciones (`dos-cortes`) | Refuerza palo con alto peso | Baja carta a revisión explícita |
| `basto` | `3` cortes / interrupciones (`tres-cortes`) | Refuerza palo con alto peso | Baja carta a revisión explícita |

> **Nota**: Cualquier mazo cuya pinta difiera (o carezca de pinta) se soporta mediante esta tabla editable y la regla de no penalización ante ausencia de pinta.

### Criterios de Calidad y Evaluación Offline
Antes y después de reemplazar el motor heurístico, toda versión de `local-ocr-engine.js` se evalúa bajo los siguientes criterios obligatorios:
1. **Alta precisión y abstención antes que velocidad**: ante cualquier duda, el motor debe abstenerse (baja confianza o alternativas) y derivar a confirmación explícita antes que arriesgar un error.
2. **100% local y sin terceros**: cero envío de frames, cero telemetría, cero CDNs externos y cero dependencias externas no aprobadas.
3. **Ejecución en teléfonos de gama media**: latencia y memoria acotadas para operar en tiempo real razonable en dispositivos móviles cotidianos sin bloquear la UI.
4. **Cero aceptaciones dudosas**: tasa objetivo de **0 falsos positivos aceptados** sin revisión explícita (`vistaPreviaLista === true` solo cuando la lectura es inequívoca).
5. **Generalización medida con split estricto por mazo**: el dataset offline (`tests/fixtures/scanner/`) separa estrictamente los mazos de entrenamiento/validación (`train`, `val`) de los mazos de prueba no vistos (`test_ood`). Ningún mazo presente en `test_ood` puede aparecer en `train`, garantizando que las métricas reflejen generalización real entre barajas distintas y no memorización de un único mazo.
6. **Métricas base monitoreadas en el arnés (`tests/contract/scanner-eval-harness.test.js`)**:
   - Exactitud por carta (valor, palo y carta completa).
   - Tasa de abstención (derivación a revisión explícita / captura parcial).
   - Falsos positivos aceptados automáticamente.
