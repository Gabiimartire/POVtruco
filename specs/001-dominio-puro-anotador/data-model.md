# Data Model: Núcleo Puro de Dominio y Anotador (Fase 1)

**Feature**: `001-dominio-puro-anotador`  
**Date**: 2026-12-25  
**Spec**: [spec.md](spec.md)

## 1. Entidades del Dominio de Truco

### 1.1 `Palo` (Enumeración cerrada)
Valores permitidos:
- `'oro'`
- `'copa'`
- `'espada'`
- `'basto'`

### 1.2 `NumeroCarta` (Conjunto numérico cerrado)
Valores enteros estrictos permitidos (`typeof numero === 'number' && Number.isInteger(numero)`):
- `1, 2, 3, 4, 5, 6, 7, 10, 11, 12`
- Excluidos explícitamente: `8`, `9`, `0`, negativos, decimales, strings numéricos (`"1"`, `"0"`), comodines.

### 1.3 `Carta` (Objeto inmutable / `Object.freeze`)
Representa un naipe canónico de la baraja española de 40 cartas.

| Campo | Tipo | Reglas de validación / Dominio |
|-------|------|--------------------------------|
| `id` | `string` | Clave única determinista `${numero}-${palo}` (ej. `"1-espada"`, `"4-oro"`). |
| `numero` | `number` | Entero estricto en `[1..7, 10..12]`. |
| `palo` | `Palo` | Uno de `'oro' \| 'copa' \| 'espada' \| 'basto'`. |
| `peso` | `number` | Entero estricto `0..13` según jerarquía oficial de 14 niveles. |
| `envido` | `number` | Entero estricto `0..7` (`1..7` nominal; `10, 11, 12` → `0`). |

#### Tabla SSOT de Jerarquía Oficial (14 niveles, `0` a `13`)

| Peso (`number`) | Cartas | Cantidad |
|-----------------|--------|----------|
| `13` | `1-espada` | 1 |
| `12` | `1-basto` | 1 |
| `11` | `7-espada` | 1 |
| `10` | `7-oro` | 1 |
| `9` | `3` (oro, copa, espada, basto) | 4 |
| `8` | `2` (oro, copa, espada, basto) | 4 |
| `7` | `1-oro`, `1-copa` (anchos falsos) | 2 |
| `6` | `12` (oro, copa, espada, basto) | 4 |
| `5` | `11` (oro, copa, espada, basto) | 4 |
| `4` | `10` (oro, copa, espada, basto) | 4 |
| `3` | `7-copa`, `7-basto` (sietes falsos) | 2 |
| `2` | `6` (oro, copa, espada, basto) | 4 |
| `1` | `5` (oro, copa, espada, basto) | 4 |
| `0` | `4` (oro, copa, espada, basto) | 4 |
| **Total** | | **40 cartas** |

### 1.4 `CartaInput` (Contrato agnóstico de entrada)
Forma mínima aceptada desde cualquier productor (selector manual, adaptador de escáner con fallback manual o deserializador de sesión):

| Campo | Tipo | Obligatorio | Validación |
|-------|------|-------------|------------|
| `numero` | `number` | Sí | Entero estricto en `[1..7, 10..12]`. |
| `palo` | `Palo` | Sí | String exacto en `PALOS`. |

> Si la entrada incluye campos adicionales (`peso`, `envido`, `id`), el normalizador los ignora o verifica consistencia y devuelve siempre la `Carta` canónica congelada de la baraja SSOT. Nunca confía en un `peso` o `envido` externo.

### 1.5 `Mano` (`readonly [Carta, Carta, Carta]`)
Colección ordenada e inmutable de exactamente 3 `Carta` distintas (`new Set(mano.map(c => c.id)).size === 3`).

### 1.6 `ResultadoComparacionCarta` ("A qué mata")
Resultado determinista de comparar una `Carta` válida contra las otras 39 cartas de la baraja española (sin excluir las otras 2 cartas de la mano).

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `carta` | `Carta` | La carta consultada. |
| `mata` | `readonly Carta[]` | Cartas con `c.peso < carta.peso` (ordenadas por peso descendente). |
| `empata` | `readonly Carta[]` | Cartas distintas a `carta` con `c.peso === carta.peso`. |
| `pierde` | `readonly Carta[]` | Cartas con `c.peso > carta.peso` (ordenadas por peso ascendente o descendente consistente). |

**Invariante**: `mata.length + empata.length + pierde.length === 39`, con intersección vacía entre los tres conjuntos y sin incluir `carta`.

### 1.7 `ResultadoEnvido` (Sin Flor)
Resultado puro e inmutable del cálculo de envido sobre una `Mano`.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `puntos` | `number` | Entero `0..7` (3 palos distintos) o `20..33` (2 o 3 cartas del mismo palo). |
| `cartasUsadas` | `readonly Carta[]` | 2 cartas (cuando hay par/trío del mismo palo, eligiendo las 2 de mayor `envido`) o 1 carta (la de mayor `envido` cuando son 3 palos distintos). |
| `tieneEnvidoDePalo` | `boolean` | `true` si al menos 2 cartas comparten palo; `false` si los 3 palos son distintos. |

> **Regla cerrada**: No incluye ningún campo `flor` ni lógica de detección/cálculo de Flor.

### 1.8 `EvaluacionMano`
Agregado completo devuelto por `evaluarMano(cartas)`:

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `mano` | `Mano` | Copia inmutable de las 3 cartas canónicas en el orden recibido. |
| `jerarquia` | `readonly { carta: Carta, peso: number, nivel: number }[]` | Evaluación jerárquica por carta (`peso` en `0..13`). |
| `envido` | `ResultadoEnvido` | Resultado exacto del envido (sin Flor). |
| `comparaciones` | `readonly ResultadoComparacionCarta[]` | Resultado "a qué mata" (con `mata`, `empata`, `pierde`) para cada una de las 3 cartas. |

---

## 2. Entidades del Módulo de Anotador (0–30)

### 2.1 `EquipoId`
- `'nosotros'` | `'ellos'`

### 2.2 `ZonaPuntaje`
- `'malas'` (`0 <= puntos <= 15`)
- `'buenas'` (`16 <= puntos <= 30`)

### 2.3 `EstadoEquipo` (Inmutable)
| Campo | Tipo | Reglas |
|-------|------|--------|
| `puntos` | `number` | Entero estricto en `0..30`. |
| `zona` | `ZonaPuntaje` | `'malas'` si `puntos <= 15`; `'buenas'` si `puntos >= 16`. |
| `gano` | `boolean` | `true` si y solo si `puntos === 30`. |

### 2.4 `InstantaneaMarcador` (Inmutable)
| Campo | Tipo | Descripción |
|-------|------|-------------|
| `nosotros` | `number` | Puntaje entero `0..30`. |
| `ellos` | `number` | Puntaje entero `0..30`. |

### 2.5 `EstadoAnotador` (Inmutable)
| Campo | Tipo | Descripción |
|-------|------|-------------|
| `equipos` | `Readonly<{ nosotros: EstadoEquipo, ellos: EstadoEquipo }>` | Estado actual de ambos equipos. |
| `ganador` | `EquipoId \| null` | `'nosotros'`, `'ellos'` o `null` si ninguno llegó a 30. |
| `historial` | `readonly InstantaneaMarcador[]` | Pila inmutable de estados previos para `deshacer`. |
| `puedeDeshacer` | `boolean` | `historial.length > 0`. |

### Transiciones de Estado del Anotador

```text
[Inicial: nosotros=0, ellos=0, historial=[]]
   |-- sumarPuntos(estado, equipo, delta > 0):
   |     nuevo = min(30, actual + delta)
   |     si nuevo === actual -> devuelve estado sin cambios (no apila historial)
   |     si nuevo !== actual -> apila instantánea previa, actualiza puntos/zona/ganador
   |-- restarPuntos(estado, equipo, delta > 0):
   |     nuevo = max(0, actual - delta)
   |     si nuevo === actual -> devuelve estado sin cambios (no apila historial)
   |     si nuevo !== actual -> apila instantánea previa, actualiza puntos/zona/ganador
   |-- deshacer(estado):
   |     si historial.length === 0 -> devuelve estado sin cambios
   |     si historial.length > 0 -> restaura última instantánea y quita tope del historial
   |-- reiniciar(estado):
         si ya está en (0, 0) y historial vacío -> devuelve estado inicial
         si había puntos -> reinicia a (0, 0) con historial limpio (o configurable; por defecto historial limpio para nueva partida)
```
