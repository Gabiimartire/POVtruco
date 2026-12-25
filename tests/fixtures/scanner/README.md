# Fixtures de Evaluación Offline del Escáner (`tests/fixtures/scanner/`)

Este directorio define la estructura y el manifest para evaluar de forma reproducible y **100% offline** el motor de reconocimiento de cartas (`src/adapters/local-ocr-engine.js`) detrás de `OcrEnginePort`, siguiendo los criterios de la enmienda de [ADR 0003](../../../docs/decisions/0003-motor-ocr-local-y-fallback.md).

## 1. Organización de fotos por mazo (Split estricto por mazo)

Para medir **generalización real** y evitar sobreajuste a un único mazo o tipografía, las fotos deben organizarse en subcarpetas por mazo físico:

```text
tests/fixtures/scanner/
├── README.md
├── labels.example.json       # Plantilla versionada de ejemplo
├── labels.json               # Manifest local con tus fotos reales (opcional)
├── mazo-a/                   # Split: train (ej. Fournier clásico con pinta)
│   ├── 001-luz-buena.jpg
│   ├── 002-reflejo.jpg
│   └── 003-inclinacion.jpg
├── mazo-b/                   # Split: train o val (ej. mazo distinto / desgastado)
│   ├── 001-mano-parcial.jpg
│   └── 002-sin-pinta.jpg
└── mazo-test-no-visto/       # Split: test_ood (mazo reservado, NUNCA en train)
    ├── 001-luz-buena.jpg
    ├── 002-reflejo.jpg
    └── 003-mano-parcial.jpg
```

### Regla de oro del split por mazo
- **Ningún `mazo` presente en `test_ood` puede aparecer en `train`** (y se recomienda mantenerlo también aislado de `val`).
- El arnés en `tests/contract/scanner-eval-harness.test.js` verifica esta invariante automáticamente y falla si detecta fuga de datos entre mazos.

## 2. Condiciones reales recomendadas al capturar

Cada mazo debería incluir muestras representativas de mesa real de Truco:
- **Luz buena**: iluminación pareja, sin sombras duras, 3 cartas completas visibles.
- **Reflejo**: brillo especular sobre naipes plastificados o bajo lámpara directa.
- **Inclinación**: ángulo de cámara típico en mano o sobre mesa (perspectiva no frontal, rotación leve).
- **Mano parcial (`1–2` cartas)**: cartas parcialmente tapadas o solo 1–2 naipes visibles en el encuadre (el pipeline debe abstenerse y derivar a captura parcial / fallback manual).
- **Pinta presente vs. ausente**: incluir mazos con marcas laterales ("pinta") y mazos sin pinta o con bordes desgastados para validar que la tabla de mapeo editable ayuda cuando existe y no penaliza cuando falta.

## 3. Esquema del manifest (`labels.example.json` / `labels.json`)

Cada entrada del arreglo JSON sigue exactamente este esquema:

```json
{
  "archivo": "mazo-a/001-luz-buena.jpg",
  "mazo": "mazo-a",
  "split": "train",
  "cartasEsperadas": [
    { "valor": 1, "palo": "espada" },
    { "valor": 7, "palo": "oro" },
    { "valor": 3, "palo": "basto" }
  ],
  "tienePinta": true,
  "notas": "Luz natural pareja, 3 cartas frontales sin reflejo."
}
```

### Campos
- `archivo` (`string`): ruta relativa dentro de `tests/fixtures/scanner/`.
- `mazo` (`string`): identificador único del mazo físico (ej. `mazo-a`, `mazo-b`, `mazo-test-no-visto`).
- `split` (`"train" | "val" | "test_ood"`): partición asignada a la muestra.
- `cartasEsperadas` (`Array<{ valor: number, palo: "oro" | "copa" | "espada" | "basto" }>`): cartas reales visibles en la foto, validadas contra la baraja española SSOT de 40 cartas (`1`–`7`, `10`–`12`, sin `8`, `9` ni duplicados).
- `tienePinta` (`boolean`): indica si el mazo/foto presenta marcas laterales de pinta junto al número.
- `notas` (`string`): descripción breve de la condición real (iluminación, reflejo, inclinación, mano parcial, desgaste).

## 4. Cómo ejecutar el arnés de evaluación

```bash
# Correr toda la suite del proyecto (incluye el arnés)
npm test

# Correr únicamente el arnés de evaluación del escáner
node --test tests/contract/scanner-eval-harness.test.js
```

El arnés valida el manifest, verifica el split estricto por mazo y calcula las métricas base:
- **Exactitud por carta** (valor, palo y carta completa).
- **Tasa de abstención** (muestras/cartas derivadas a revisión explícita o no aceptadas automáticamente).
- **Falsos positivos aceptados** (objetivo: `0` aceptaciones automáticas erróneas).
