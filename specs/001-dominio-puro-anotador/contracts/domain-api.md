# Contract: API Pública del Núcleo Puro de Dominio y Anotador

**Feature**: `001-dominio-puro-anotador`  
**Module Root**: `src/domain/`  
**Format**: Native ES Modules (`.js`) with JSDoc type contracts — zero DOM, CSS, or framework dependencies.

---

## 1. `src/domain/deck.js` (SSOT de la Baraja Española)

### Constantes exportadas (congeladas)
- `PALOS`: `readonly ['oro', 'copa', 'espada', 'basto']`
- `NUMEROS_VALIDOS`: `readonly [1, 2, 3, 4, 5, 6, 7, 10, 11, 12]`
- `MAZO_40`: `readonly Carta[]` (exactamente 40 cartas congeladas)

### Funciones exportadas
- `crearMazo(): readonly Carta[]`
  - Devuelve una copia superficial congelada de las 40 cartas canónicas.
- `esPaloValido(palo): boolean`
  - `true` si y solo si `typeof palo === 'string'` y pertenece a `PALOS`.
- `esNumeroValido(numero): boolean`
  - `true` si y solo si `typeof numero === 'number' && Number.isInteger(numero)` y pertenece a `NUMEROS_VALIDOS`.
- `obtenerCarta(numero, palo): Carta`
  - Devuelve la `Carta` canónica congelada. Lanza `RangeError` / `TypeError` descriptivo si `numero` o `palo` no son válidos (ej. `8`, `9`, `"4"`, `'diamante'`).
- `normalizarCarta(entrada): Carta`
  - Valida `{ numero, palo }` con tipos estrictos y devuelve la `Carta` canónica de `MAZO_40`.

---

## 2. `src/domain/hierarchy.js` (Jerarquía 0–13 y "A qué mata")

### Funciones exportadas
- `obtenerPesoCarta(carta): number`
  - Devuelve el entero estricto `0..13` de la carta canónica (`4` → `0`, `1-espada` → `13`).
- `compararCartas(cartaA, cartaB): 'mata' | 'empata' | 'pierde'`
  - Normaliza ambas cartas y compara estrictamente sus pesos numéricos:
    - `pesoA > pesoB` → `'mata'`
    - `pesoA === pesoB` → `'empata'`
    - `pesoA < pesoB` → `'pierde'`
- `consultarAQueMata(carta, mazo = MAZO_40): ResultadoComparacionCarta`
  - Evalúa `carta` contra las otras 39 cartas de `mazo` (excluyendo únicamente la propia carta por `id`, sin excluir otras cartas de la mano).
  - Devuelve `{ carta, mata, empata, pierde }` congelado, garantizando:
    - `4` (peso `0`): `mata.length === 0`, `empata.length === 3`, `pierde.length === 36`.
    - `1-espada` (peso `13`): `mata.length === 39`, `empata.length === 0`, `pierde.length === 0`.

---

## 3. `src/domain/envido.js` (Cálculo Puro e Inmutable de Envido, Sin Flor)

### Funciones exportadas
- `obtenerValorEnvidoCarta(carta): number`
  - `1..7` → su valor nominal; `10, 11, 12` → `0`.
- `calcularEnvido(mano): ResultadoEnvido`
  - Valida que `mano` sea una mano válida de 3 cartas distintas (contrato `Carta[]`).
  - **No muta** el arreglo `mano` ni sus elementos.
  - Reglas:
    - 2 cartas del mismo palo: `v1 + v2 + 20`.
    - 3 cartas del mismo palo: suma de los 2 mayores valores de envido `+ 20` (sin detección ni cálculo de Flor).
    - 3 palos distintos: `Math.max(v1, v2, v3)` (`0..7`).
  - Devuelve `{ puntos, cartasUsadas, tieneEnvidoDePalo }` congelado.

---

## 4. `src/domain/hand.js` (Contrato Agnóstico `Carta[]` y Evaluación de Mano)

### Funciones exportadas
- `validarMano(cartas): { valida: true, mano: Mano } | { valida: false, error: string }`
  - Valida que `cartas` sea un `Array` de longitud exacta `3`, que cada elemento cumpla `CartaInput` con tipos estrictos y que las 3 cartas sean distintas por `id`.
- `crearMano(cartas): Mano`
  - Usa `validarMano(cartas)`. Si es válida devuelve una copia congelada de 3 `Carta` canónicas en el orden recibido; si no, lanza error descriptivo.
- `evaluarMano(cartas): EvaluacionMano`
  - Punto de entrada agnóstico principal para selector manual y futuro adaptador de escáner.
  - No muta `cartas`.
  - Devuelve `{ mano, jerarquia, envido, comparaciones }` congelado.

---

## 5. `src/domain/scoreboard.js` (Anotador Inmutable 0–30 con Undo)

### Constantes exportadas
- `PUNTAJE_MINIMO = 0`
- `PUNTAJE_LIMITE_MALAS = 15`
- `PUNTAJE_INICIO_BUENAS = 16`
- `PUNTAJE_MAXIMO = 30`
- `EQUIPOS = Object.freeze(['nosotros', 'ellos'])`

### Funciones exportadas
- `clasificarZona(puntos): 'malas' | 'buenas'`
  - Valida entero `0..30`; devuelve `'malas'` para `0..15` y `'buenas'` para `16..30`.
- `crearAnotador(inicial = { nosotros: 0, ellos: 0 }): EstadoAnotador`
  - Valida puntajes enteros `0..30` y devuelve estado inicial inmutable con `historial: []`.
- `sumarPuntos(estado, equipo, cantidad = 1): EstadoAnotador`
  - Valida `equipo` (`'nosotros' | 'ellos'`) y `cantidad` (entero positivo `>= 1`).
  - Acota al máximo `30` (`Math.min(30, actual + cantidad)`). Si el puntaje no cambia (ya estaba en `30`), retorna `estado` sin alterar el historial.
- `restarPuntos(estado, equipo, cantidad = 1): EstadoAnotador`
  - Valida `equipo` y `cantidad` (entero positivo `>= 1`).
  - Acota al mínimo `0` (`Math.max(0, actual - cantidad)`). Si el puntaje no cambia (ya estaba en `0`), retorna `estado` sin alterar el historial.
- `deshacer(estado): EstadoAnotador`
  - Si `historial` está vacío, retorna `estado` sin cambios.
  - Si hay historial, restaura la última instantánea y elimina ese elemento del historial.
- `reiniciarAnotador(): EstadoAnotador`
  - Retorna un nuevo estado inicial `(0, 0)` con historial vacío.

---

## 6. `src/domain/storage.js` (Validación Segura de Persistencia y Prevención de XSS)

### Funciones exportadas
- `sanitizarTextoSeguro(valor, maxLongitud = 64): string`
  - Garantiza que una cadena externa se convierta en texto plano seguro (rechazando o neutralizando caracteres de marcado HTML `<`, `>`, `"`, `'`, `` ` `` y caracteres de control) para prevenir XSS si un adaptador de UI la renderiza.
- `serializarMano(mano): string`
  - Valida la mano con `crearMano` y serializa únicamente `{ numero, palo }[]` en JSON limpio.
- `deserializarMano(rawJson): Mano | null`
  - Parsea en `try/catch`, verifica que sea arreglo de 3 objetos válidos con `validarMano`, y retorna `Mano` canónica o `null` si los datos son ausentes, corruptos o tienen tipos inválidos (nunca lanza excepción no controlada).
- `serializarAnotador(estado): string`
  - Serializa `{ nosotros, ellos, historial }` con enteros validados `0..30`.
- `deserializarAnotador(rawJson): EstadoAnotador`
  - Parsea en `try/catch`, valida estrictamente que todos los puntajes (actuales e historial) sean enteros en `0..30`. Ante cualquier corrupción, formato inválido o inyección, degrada de forma segura devolviendo `crearAnotador()` (estado inicial limpio `0–0`).
- `cargarDesdeStorage(storage, clave, deserializador, fallback)` / `guardarEnStorage(storage, clave, valor, serializador)`
  - Helpers agnósticos que aceptan cualquier `storage` con `{ getItem, setItem }` (en baseline `sessionStorage`; en tests un objeto en memoria), capturando errores de acceso/cuota y aplicando siempre validación estricta.
