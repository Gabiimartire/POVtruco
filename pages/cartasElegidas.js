let params = new URLSearchParams(window.location.search)
window.addEventListener('DOMContentLoaded', () => {
  document.body.classList.add('loaded')
})
let cartas = JSON.parse(sessionStorage.getItem('cartas'))
let mazo = JSON.parse(sessionStorage.getItem('mazo'))
let contenedor = document.getElementById('cartas-seleccionadas')

cartas.forEach(carta => {
  let div = document.createElement('div')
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
      </div>`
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
  contenedor.appendChild(div)
})

let palos = [
  { id: 'oro', color: 'bg-yellow-600' },
  { id: 'copa', color: 'bg-red-600' },
  { id: 'espada', color: 'bg-blue-600' },
  { id: 'basto', color: 'bg-green-600' }
]
let contenedor_de_cartas = document.getElementById('contenedor-de-cartas')
function mostrar_cartas (cartas, peso) {
  contenedor_de_cartas.innerHTML = ''
  palos.forEach(palo => {
    let paloDiv = document.createElement('div')
    paloDiv.className = 'mb-6'
    let titulo = document.createElement('h2')
    titulo.textContent = palo.id.toUpperCase()
    titulo.className = 'md:text-2xl text-xl text-white text-center mt-2 font-bold mb-2'
    paloDiv.appendChild(titulo)
    let cartasDiv = document.createElement('div')
    cartasDiv.className =
      'flex flex-wrap gap-2 justify-center items-center md:px-7'
    cartas
      .filter(c => c.palo === palo.id && c.peso <= peso)
      .sort((a, b) => b.peso - a.peso)
      .forEach(num => {
        if (peso === 0) {
          let cardEl = document.createElement('div')
          cardEl.className = `border rounded-lg w-20 h-32 p-2 flex flex-col ${num.color} 
                      opacity-0 translate-y-5 transition-all duration-500`

          cardEl.innerHTML = `<p class="text-center text-white font-semibold items-center justify-center">No le gana a ninguna</p>`

          cartasDiv.appendChild(cardEl)
          requestAnimationFrame(() => {
            cardEl.classList.remove('opacity-0', 'translate-y-5')
          })
        } else if (num.peso < peso) {
          let cardEl = document.createElement('div')
          cardEl.className = `border rounded-lg w-20 h-32 p-2 flex flex-col ${num.color} 
                      opacity-0 translate-y-5 transition-all duration-500`

          cardEl.innerHTML = `
    <div class="flex justify-between text-white font-bold">
      <span>${num.numero}</span>
    </div>
    <div class="flex-1 flex items-center text-center justify-center text-lg text-white">
      ${num.palo.toUpperCase()}
    </div>
    <div class="flex justify-end text-white font-bold">
      <span>${num.numero}</span>
    </div>`
          cartasDiv.appendChild(cardEl)
          requestAnimationFrame(() => {
            cardEl.classList.remove('opacity-0', 'translate-y-5')
          })
        }
      })
    paloDiv.appendChild(cartasDiv)
    contenedor_de_cartas.appendChild(paloDiv)
  })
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
        <span class="text-3xl">${carta.numero}</span>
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
function mostrar_dichos(){
}
function mostrar_senas(){
}
document.getElementById('btn-senas').addEventListener('click', mostrar_senas(cartas))
document.getElementById('btn-dichos').addEventListener('click', mostrar_dichos(cartas))
