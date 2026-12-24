# Game Logic — Análisis de la Lógica del Truco

> **Estado del documento**: Baseline de auditoría (Fase 1). Documenta exactamente lo que hace el código actual, sin asumir que todas las reglas implementadas son completas o correctas.

---

## 1. Representación de las cartas (Confirmado)

Definida en `app/main.js:13-61`:
- **Palos**: `oro` (`bg-yellow-600`, `#ca8a04`), `copa` (`bg-red-600`, `#E53935`), `espada` (`bg-blue-600`, `#2563EB`), `basto` (`bg-green-600`, `#22C55E`).
- **Números válidos**: `[1, 2, 3, 4, 5, 6, 7, 10, 11, 12]` → **40 cartas**.
- **Estructura de objeto**:
  ```js
  { numero, palo, peso, color, colorhexa, envido }
  ```
- **Inconsistencia de tipos confirmada (`app/main.js:112-119`)**: al seleccionar una carta, el objeto se reconstruye leyendo `carta.dataset.*`, por lo que `numero`, `peso` y `envido` pasan a ser **`string`** en el array `cartas` guardado en `sessionStorage`, mientras que `mazo` conserva esos campos como **`number`**.

---

## 2. Jerarquía de cartas y evaluación de calidad (Confirmado)

Definida en `app/main.js:19-36` (`cartas_especiales` y `cartas_comunes`) en 14 niveles de `peso` (0 a 13), y evaluada individualmente en `app/img/pages/cartasElegidas.js:14-23`:

| Peso | Cartas | Etiqueta de calidad en UI |
| :---: | :--- | :--- |
| `13` | 1 de espada | **Demasiado BUENA** |
| `12` | 1 de basto | **Demasiado BUENA** |
| `11` | 7 de espada | **Muy Buena** |
| `10` | 7 de oro | **Muy Buena** |
| `9` | 3 (todos los palos) | **Buena** |
| `8` | 2 (todos los palos) | **Buena** |
| `7` | 1 de oro y 1 de copa | **Media** |
| `6` | 12 (todos los palos) | **Media** |
| `5` | 11 (todos los palos) | **Media** |
| `4` | 10 (todos los palos) | **Mala** |
| `3` | 7 de copa y 7 de basto | **Mala** |
| `2` | 6 (todos los palos) | **Mala** |
| `1` | 5 (todos los palos) | **Mala** |
| `0` | 4 (todos los palos) | **Mala** |

### Comportamiento de "a qué cartas mata" (`cartasElegidas.js:58-192`)
- **Bug confirmado con la carta 4 (`peso === 0`)**: en la línea 61 se evalúa `if (peso === 0)` con igualdad estricta, pero `carta.peso` es el string `"0"`. La condición siempre da `false`, por lo que **nunca se muestra `'No le gana a ninguna'`** y el contenedor queda vacío.
- Filtra `mazo.filter(c => c.peso < peso)` (funciona para pesos 1–13 por coerción implícita `number < string`).
- **No excluye las otras 2 cartas que ya posee el jugador** en su mano.
- **No informa empates (*parda*)** con cartas de igual peso.
- Agrupa las cartas vencidas por `peso`: si un grupo tiene más de 1 carta y `p <= 9`, renderiza una carta `"VARIAS"` con degradado diagonal según los palos y badge `xN`; al hacer clic abre el modal `"Mata a todas estas"`.

---

## 3. Cálculo del Envido (Confirmado)

Implementado en `app/main.js:37-48` y `app/img/pages/cartasElegidas.js:194-273`:

- **Tabla de valores individuales**: `1..7` valen su número; `10, 11, 12` valen `0`.
- **Detección de combinaciones del mismo palo**:
  - Filtra en `repetidas` todas las cartas cuyo palo coincide con al menos otra carta de la mano.
  - **2 cartas del mismo palo**: calcula `parseInt(repetidas[0].envido) + parseInt(repetidas[1].envido) + 20`.
  - **3 cartas del mismo palo**: ordena `repetidas` ascendente por `envido` y elimina la menor con `.shift()`, calculando el envido con las 2 más altas. **No detecta ni menciona Flor.**
  - **3 cartas de palos distintos**: ordena el array global `cartas` en su lugar (`cartas.sort((a, b) => b.envido - a.envido)`) y muestra `[cartas[0]]`.
- **Anomalías confirmadas**:
  - Con 3 palos distintos (`repetidas.length === 1`), la variable local `envido` permanece en `0` en lugar de recibir `repetidas[0].envido`. El título sí muestra el valor correcto, y como `0 <= 23`, el mensaje cualitativo coincide por accidente con el rango bajo.
  - `cartas.sort(...)` muta el array global `cartas`, alterando el orden de visualización si el usuario presiona luego **Señas y Comunicacion**.
- **Recomendación cualitativa implementada**:
  - `<= 23`: *"Mmm... Muy poco para cantar/aceptar el envido"*
  - `24 a 27`: *"Estas justo, capaz para algo sirve"*
  - `28 a 30`: *"Estas muuy bien"*
  - `31 a 33`: *"Si no ganas con esto, retirate"*

---

## 4. Sistema de señas y comunicación (Confirmado)

Implementado en `mostrar_senas` (`cartasElegidas.js:276-321`). El diccionario `referencias` se instancia en cada clic y busca primero `${numero}-${palo}` y luego `${numero}`:

| Carta(s) | Seña implementada | Dicho implementado |
| :--- | :--- | :--- |
| 1 de espada | Levantar las cejas | La mejor(alcanza con la seña) |
| 1 de basto | Guiñar un ojo | La segunda(suele alcanzar con la seña) |
| 7 de espada | Sonreír hacia la derecha | Si pone Mato |
| 7 de oro | Sonreír hacia la izquierda | Hago primera |
| 3 (todos) | Morderse el labio inferior | Vengan / Pongo |
| 2 (todos) | Beso | Patito - Capaz pasa/Lo hago saltar |
| 1 de oro / 1 de copa | Abrí la boca como un pez | Falso - Pongo un falso para que salten |
| 12 (todos) | Fruncir el ceño | Un rey - Pongo algo muy tranqui |
| 11 (todos) | Apretar los labios | Caballo - Voy |
| 7 de basto / 7 de copa | Cerrar los ojos | Un falso - Voy |
| 4, 5, 6, 10 | Cerrar los ojos | Voy |

*(La clave `"1-copa"` está duplicada de forma redundante respecto al fallback `"1"`).*

---

## 5. Reconocimiento de combinaciones y restricciones (Confirmado)

- **Restricción única**: la mano debe tener exactamente 3 cartas distintas (no permite repetidas porque cada carta del mazo de 40 es única en el DOM).
- **Ausencias**: no evalúa la calidad global de la mano completa, no reconoce combinaciones (Flor, pares de cartas bravas, etc.) ni contempla dinámicas de rondas (primera/segunda/tercera) o cantos de Truco.

## 6. Pendiente de definir con reglas de negocio

- Validar si las señas y dichos actuales se ajustan al criterio deseado para jugadores principiantes.
- Definir si se incorporará soporte para **Flor** (y si debe ser configurable).
- Definir si la consulta "a qué mata" debe descontar las otras 2 cartas de la mano propia y mostrar empates (*parda*).
