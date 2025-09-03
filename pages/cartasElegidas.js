let params = new URLSearchParams(window.location.search)
window.addEventListener('DOMContentLoaded', () => {
  document.body.classList.add('loaded')
})
let cartas = JSON.parse(sessionStorage.getItem('cartas'))
let mazo = JSON.parse(sessionStorage.getItem('mazo'))
let contenedor = document.getElementById('cartas-seleccionadas')

cartas.forEach(carta => {
  let div = document.createElement('div')
  let div2 = document.createElement('div')
  div2.className = "flex flex-col items-center justify-between"
  let estado = document.createElement('div')
  estado.className = "text-center text-white font-semibold items-center justify-center"
estado.innerHTML = carta.peso >= 0 && carta.peso <= 4 
    ? `<p class="text-red-800 [text-shadow:0_0_1px_#991b1b]">Mala</p>` 
    : carta.peso >= 5 && carta.peso <= 7 
        ? `<p class="text-orange-600 [text-shadow:0_0_1px_#c2410c]">Media</p>` 
        : carta.peso == 8 || carta.peso == 9 
            ? `<p class="text-yellow-800 [text-shadow:0_0_2px_#b45309]">Buena</p>` 
            : carta.peso >= 10 && carta.peso <= 11 
                ? `<p class="text-green-800 [text-shadow:0_0_2px_#166534]">Muy Buena</p>` 
                : 
                 `<p class="text-white font-bold [text-shadow:0_0_5px_#3b82f6,0_0_10px_#3b82f6]">Demasiado<br>BUENA</p>`;
  div.className = `border rounded-lg w-20 h-32 p-4 sm:w-24 sm:h-36 flex flex-col ${carta.color} text-white`
  div.innerHTML = `
      <div class="flex justify-between font-bold ">
        <span class="sm:text-xl">${carta.numero}</span>
      </div>
      <div class="flex-1 flex items-center justify-center sm:text-xl sm:font-bold">
        ${carta.palo.toUpperCase()}
      </div>
      <div class="flex justify-end font-bold">
       <span class="sm:text-xl">${carta.numero}</span>
      </div>
  `
  div.addEventListener('click', () => {
    mostrar_cartas(mazo, carta.peso)
    div.classList.add(
      'scale-110',
      'transition-transform',
      'duration-300',
      'ease-in-out'
    )
    setTimeout(() => {
      div.classList.remove('scale-110')
    }, 300)
  })
  div2.appendChild(estado)
  div2.appendChild(div)
  contenedor.appendChild(div2)
})

let palos = [
  { id: 'oro', color: 'bg-yellow-600' },
  { id: 'copa', color: 'bg-red-600' },
  { id: 'espada', color: 'bg-blue-600' },
  { id: 'basto', color: 'bg-green-600' }
]
let contenedor_de_cartas = document.getElementById('contenedor-de-cartas')

function mostrar_cartas(cartas, peso) {
  contenedor_de_cartas.innerHTML = '';

  const cartasDiv = document.createElement('div');
  cartasDiv.className = 'flex flex-wrap gap-3 justify-center items-start md:px-7';

  // Caso especial: no le gana a ninguna
  if (peso === 0) {
    const msg = document.createElement('div');
    msg.className = 'border rounded-lg w-40 p-3 text-center bg-gray-800 text-white';
    msg.textContent = 'No le gana a ninguna';
    cartasDiv.appendChild(msg);
    contenedor_de_cartas.appendChild(cartasDiv);
    return;
  }

  // Filtrar y ordenar
  const filtradas = cartas.filter(c => c.peso < peso).sort((a, b) => b.peso - a.peso);

  // Agrupar por peso
  const grupos = {};
  for (const c of filtradas) {
    (grupos[c.peso] ??= []).push(c);
  }

  const pesos = Object.keys(grupos).sort((a, b) => b - a);

  for (const p of pesos) {
  const grupo = grupos[p];
  const base = grupo[0]; // representativa

  const groupEl = document.createElement('div');
  groupEl.className = 'relative w-20 h-32 cursor-pointer';

  const cardEl = document.createElement('div');
  cardEl.className = `border rounded-lg w-20 h-32 p-2 flex flex-col 
                      opacity-0 translate-y-5 transition-all duration-500`;

  // Si son varias y no son únicas → gradient dinámico
  if (grupo.length > 1 && p <= 9) {
    const colores = grupo.map(c => {
      switch (c.palo) {
        case "oro": return "#ca8a04";   // amarillo Tailwind bg-yellow-600
        case "copa": return "#dc2626";  // rojo Tailwind bg-red-600
        case "espada": return "#2563eb"; // azul Tailwind bg-blue-600
        case "basto": return "#16a34a"; // verde Tailwind bg-green-600
        default: return "#111827";      // gris oscuro
      }
    });
  // calcular porcentaje de franja por palo
  const step = 100 / colores.length;
  const stops = colores.map((color, i) => {
    const start = i * step;
    const end = (i + 1) * step;
    return `${color} ${start}% ${end}%`;
  });
    const gradient = `linear-gradient(135deg, ${stops.join(", ")})`;
    cardEl.style.background = gradient;

    cardEl.innerHTML = `
      <div class="flex justify-between text-white font-bold">
        <span>${base.numero}</span>
      </div>
      <div class="flex-1 flex items-center text-center justify-center text-xs md:text-sm text-white">
        VARIAS
      </div>
      <div class="flex justify-end text-white font-bold">
        <span>${base.numero}</span>
      </div>
    `;
  } else {
    // Caso normal → color propio
    cardEl.classList.add(base.color);
    cardEl.innerHTML = `
      <div class="flex justify-between text-white font-bold">
        <span>${base.numero}</span>
      </div>
      <div class="flex-1 flex items-center text-center justify-center text-xs md:text-sm text-white">
        ${base.palo.toUpperCase()}
      </div>
      <div class="flex justify-end text-white font-bold">
        <span>${base.numero}</span>
      </div>
    `;
  }

  groupEl.appendChild(cardEl);

  // Badge si son varias
  if (grupo.length > 1) {
    const badge = document.createElement('span');
    badge.className = 'absolute -top-2 -right-2 text-xs px-2 py-0.5 rounded-full bg-black/70 text-white';
    badge.textContent = `x${grupo.length}`;
    groupEl.appendChild(badge);
  }

  // Click → abrir menú flotante
  groupEl.addEventListener("click", () => {
    mostrarMenuCartas(grupo);
  });

  cartasDiv.appendChild(groupEl);

  // Animación inicial
  requestAnimationFrame(() => {
    cardEl.classList.remove('opacity-0', 'translate-y-5');
  });
}

  contenedor_de_cartas.appendChild(cartasDiv);
}


// --- Menú flotante con blur y animación ---
function mostrarMenuCartas(grupo) {
  // Fondo oscuro con blur
  const overlay = document.createElement("div");
  overlay.className = "fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 opacity-0 transition-opacity duration-300";

  // contenedor del menú
  const menu = document.createElement("div");
  menu.className = "relative bg-white rounded-xl p-4 grid grid-cols-2 gap-1 max-w-3xl shadow-2xl transform scale-90 opacity-0 transition-all duration-300";
  // botón cerrar
  const closeBtn = document.createElement("button");
  closeBtn.textContent = "✖";
  closeBtn.className = "absolute -top-3 -right-5 bg-red-600 hover:bg-red-700 text-white rounded-full w-8 h-8 flex items-center justify-center shadow-lg";
  closeBtn.addEventListener("click", () => cerrarMenu(overlay, menu));
  menu.appendChild(closeBtn);

  // mostrar cada carta del grupo
  grupo.forEach(c => {
    const cardEl = document.createElement("div");
    cardEl.className = `border rounded-lg w-24 h-36 p-2 flex flex-col ${c.color}`;
    cardEl.innerHTML = `
      <div class="flex justify-between text-white font-bold">
        <span>${c.numero}</span>
      </div>
      <div class="flex-1 flex items-center text-center justify-center text-sm text-white">
        ${c.palo.toUpperCase()}
      </div>
      <div class="flex justify-end text-white font-bold">
        <span>${c.numero}</span>
      </div>
    `;
    menu.appendChild(cardEl);
  });

  overlay.appendChild(menu);
  document.body.appendChild(overlay);

  // 🔹 Trigger animación entrada
  requestAnimationFrame(() => {
    overlay.classList.remove("opacity-0");
    menu.classList.remove("opacity-0", "scale-90");
  });
}

// --- Animación de salida ---
function cerrarMenu(overlay, menu) {
  overlay.classList.add("opacity-0");
  menu.classList.add("opacity-0", "scale-90");

  setTimeout(() => overlay.remove(), 300); // esperar fin de transición
}


function mostrar_tantos (repetidas) {
  contenedor_de_cartas.innerHTML = ''
  let cartas_tantos_div = document.createElement('div')
  cartas_tantos_div.className =
    'flex flex-wrap gap-4 mt-10 justify-center items-center md:px-7 mt-6'

  let titulo = document.createElement('h2')
    titulo.className =
    'sm:text-3xl text-blue-500 text-xl text-white text-center font-bold mt-8 mb-8 transform -translate-y-10 opacity-0 transition-all duration-500 ease-out'
    setTimeout(() => {
    titulo.classList.remove("-translate-y-10", "opacity-0")
    titulo.classList.add("translate-y-0", "opacity-100")
  }, 100)
  let envido = 0
  if (repetidas.length > 1) {
    envido = repetidas[0].envido + repetidas[1].envido + 20
    titulo.innerHTML = `Con estas 2 cartas tenes <span class="text-white text-2xl sm:text-3xl">${envido}</span> para el envido`
  } else {
    titulo.innerHTML = `Con esta carta tenes ${repetidas[0].envido} para el envido`
  }
  repetidas.forEach((carta, index) => {
    let carta_tanto = document.createElement('div')
    carta_tanto.className = `border rounded-lg p-6 flex gap-2 flex-col ${carta.color} 
                             transform translate-x-full opacity-0 transition-all duration-500 ease-out`
    carta_tanto.innerHTML = `
      <div class="flex justify-between text-white font-bold">
        <span class="text-3xl">${carta.numero}</span>
      </div>
      <div class="flex-1 flex items-center text-center justify-center text-2xl text-white">
        ${carta.palo.toUpperCase()}
      </div>
      <div class="flex justify-end text-white font-bold">
        <span class="text-3xl">${carta.numero}</span></span>
      </div>`
    cartas_tantos_div.appendChild(carta_tanto)
    setTimeout(() => {
      carta_tanto.classList.remove("translate-x-full", "opacity-0")
      carta_tanto.classList.add("translate-x-0", "opacity-100")
    }, 100 * index) 
  })
  let envido_bueno_o_malo = document.createElement('div')
  envido_bueno_o_malo.className = "text-white justify-center items-center text-center text-2xl sm:text-3xl mt-2"
  if(envido <= 23){
    envido_bueno_o_malo.innerHTML = `<span class="text-white text-2xl sm:text-3xl">Mmm... Muy poco para cantar/aceptar el envido</span>`
  }
  else if(envido > 23 && envido <28){
    envido_bueno_o_malo.innerHTML = `<span class="text-white text-2xl sm:text-3xl">Estas justo, capaz para algo sirve</span>`
  }
  else if(envido >=28 && envido <= 30){
    envido_bueno_o_malo.innerHTML = `<span class="text-white text-2xl sm:text-3xl">Estas muuy bien</span>`
  }
  else if(envido >=31 && envido <= 33){
    envido_bueno_o_malo.innerHTML = `<span class="text-white text-2xl sm:text-3xl">Si no ganas con esto, retirate</span>`
  }
  contenedor_de_cartas.appendChild(titulo)
  contenedor_de_cartas.appendChild(cartas_tantos_div)
  contenedor_de_cartas.appendChild(envido_bueno_o_malo)
}
document.getElementById('btn-tantos').addEventListener('click', () => {
  let repetidas = cartas.filter((carta, i, arr) =>
    arr.some((sigCarta, j) => j !== i && sigCarta.palo === carta.palo)
  )
  if (repetidas.length == 3) {
    repetidas.sort((a, b) => a.envido - b.envido).shift()
  }
  if (repetidas.length == 0) {
    cartas.sort((a, b) => b.envido - a.envido)
    mostrar_tantos([cartas[0]])
  } else {
    mostrar_tantos(repetidas)
  }
  sessionStorage.setItem('tantos', JSON.stringify(repetidas))
})

document.getElementById('btn-senas').addEventListener('click', () =>mostrar_senas(cartas))
function mostrar_senas(cartas){
  contenedor_de_cartas.innerHTML = ''
  cartas.forEach(carta => {
    let fila = document.createElement('div')
    fila.className = "flex items-center mb-4 gap-4"
    let divCarta = document.createElement('div')
    divCarta.className = `border rounded-lg w-20 h-32 p-4 sm:w-24 sm:h-36 flex flex-col ${carta.color} text-white`
    divCarta.innerHTML = `
      <div class="flex justify-between font-bold ">
        <span class="sm:text-xl">${carta.numero}</span>
      </div>
      <div class="flex-1 flex items-center justify-center sm:text-xl sm:font-bold">
        ${carta.palo.toUpperCase()}
      </div>
      <div class="flex justify-end font-bold">
       <span class="sm:text-xl">${carta.numero}</span>
      </div>`
    let divFrases = document.createElement('div')
    divFrases.className = "flex flex-col text-white"
    const referencias = {
      "1-espada": { sena: "Levantar las cejas", dicho: "La mejor(alcanza con la seña)"},
      "1-basto": { sena: "Guiñar un ojo", dicho: "La segunda(suele alcanzar con la seña)"},
      "7-espada": { sena: "Sonreír hacia la derecha", dicho: "Si pone Mato"},
      "7-oro": { sena: "Sonreír hacia la izquierda", dicho: "Hago primera"},
      "3": { sena: "Morderse el labio inferior", dicho: "Vengan / Pongo"},
      "2": { sena: "Beso", dicho: "Patito - Capaz pasa/Lo hago saltar"},
      "1":{sena: "Abrí la boca como un pez", dicho: "Falso - Pongo un falso para que salten"},
      "1-copa":{sena: "Abrí la boca como un pez", dicho: "Falso - Pongo un falso para que salten"},
      "12": { sena: "Fruncir el ceño", dicho: "Un rey - Pongo algo muy tranqui"},
      "7-basto": { sena: "Cerrar los ojos", dicho: "Un falso - Voy"},
      "7-copa": { sena: "Cerrar los ojos", dicho: "Un falso - Voy"},
      "11": { sena: "Apretar los labios", dicho: "Caballo - Voy"},
      "4": { sena: "Cerrar los ojos", dicho: "Voy"},
      "5": { sena: "Cerrar los ojos", dicho: "Voy"},
      "6": { sena: "Cerrar los ojos", dicho: "Voy"},
      "10": { sena: "Cerrar los ojos", dicho: "Voy"}
    }
    let key = `${carta.numero}-${carta.palo}`
    let fallbackKey = `${carta.numero}`
    let { sena, dicho } = referencias[key] || referencias[fallbackKey] || {sena: '', dicho: ''}
    let senasDiv = document.createElement('div')
    senasDiv.className = "font-bold mb-1"
    senasDiv.textContent = `Seña: ${sena}`
    let dichoDiv = document.createElement('div')
    dichoDiv.className = "font-bold"
    dichoDiv.textContent = `Dicho: ${dicho}`
    divFrases.appendChild(senasDiv)
    divFrases.appendChild(dichoDiv)
    fila.appendChild(divCarta)
    fila.appendChild(divFrases)
    contenedor_de_cartas.appendChild(fila)
  })
}
