let contenedor_de_cartas = document.getElementById("contenedor-de-cartas")
window.addEventListener("DOMContentLoaded", () => {
  document.body.classList.add("loaded")
})
const sonidoBajar = new Audio("../sounds/bajar.wav");
sonidoBajar.load()
const sonidoSubir = new Audio("../sounds/subir.wav");
sonidoSubir.load()
const sonidoReset = new Audio("../sounds/reset.wav");
sonidoReset.load()
const sonidoWarning = new Audio("../sounds/warning.mp3");
//cartas.js 
  const palos = [
  {id:'oro', color:'bg-yellow-600', colorhexa:'#ca8a04'},
  {id:'copa', color:'bg-red-600', colorhexa:'#E53935'},
  {id:'espada', color:'bg-blue-600', colorhexa:'#2563EB'},
  {id:'basto', color:'bg-green-600', colorhexa:'#22C55E'}
]
const numeros_validos = [1,2,3,4,5,6,7,10,11,12]
const cartas_especiales = new Map([
  ["1-espada", 13],
  ["1-basto", 12],
  ["7-espada", 11],
  ["7-oro", 10]
])
const cartas_comunes = {   
    3: 9,
    2: 8,
    1: 7,
    12: 6,
    11: 5,
    10: 4,
    7: 3,
    6: 2,
    5: 1,
    4: 0
}
const envido = {
  1:1
  ,2:2
  ,3:3
  ,4:4
  ,5:5
  ,6:6
  ,7:7
  ,10:0
  ,11:0
  ,12:0
}
function crear_mazo(palos, numeros, cartasEspeciales, envido, cartasComunes){
  let mazo = []
  palos.forEach(palo => {
    numeros.forEach(num => {   
        let clave = `${num}-${palo.id}`
        let peso = cartas_especiales.has(clave) 
                    ? cartas_especiales.get(clave) 
                    : cartas_comunes[num]
        mazo.push({ numero: num, palo: palo.id, peso: peso, color: palo.color, colorhexa:palo.colorhexa, envido: envido[num] })
    })
  })
  return mazo
}
const mazo = crear_mazo(palos, numeros_validos, cartas_especiales, envido, cartas_comunes)
// fin cartas/js


console.log(mazo)
function toasty(string, num, palo, color){      
    Toastify({
        text: `${string}: ${num} de  ${palo}`,
        duration: 2000,
        newWindow: true,
        gravity: "top",
        position: "left",
        stopOnFocus: true, 
        style: {
        background: `${color}`,
        width: "8em",
        height: "5rem",
        fontSize:"1.3rem",
        borderRadius:"1rem",
    },
    onClick: function(){}
  }).showToast()
}
let cartas_seleccionadas = []
// render.js
function mostrar_cartas(mazo,contenedor_de_cartas){
  mazo.forEach(carta => {
/*    let cartasDiv = document.createElement('div')
    cartasDiv.className = "flex flex-wrap gap-2 justify-center items-center md:px-7 cartita"*/
      let cardEl = document.createElement('div')
      cardEl.className = `border rounded-lg w-20 h-32 p-2 flex flex-col ${carta.color}`
      cardEl.classList.add("carta")
      cardEl.innerHTML = `
        <div class="flex justify-between text-white font-bold">
          <span>${carta.numero}</span>
        </div>
        <div class="flex-1 flex items-center text-center justify-center text-lg text-white">
          ${carta.palo.toUpperCase()}
        </div>
        <div class="flex justify-end text-white font-bold">
          <span>${carta.numero}</span>
        </div>`
      cardEl.dataset.peso = carta.peso
      cardEl.dataset.numero = carta.numero
      cardEl.dataset.palo = carta.palo
      cardEl.dataset.colorhexa = carta.colorhexa
      cardEl.dataset.color = carta.color
      cardEl.dataset.envido = carta.envido
      contenedor_de_cartas.appendChild(cardEl)
  })
}
contenedor_de_cartas.addEventListener('click', (e) => {
    const carta = e.target.closest('.carta')
    if (!carta) return

    let card = { 
        numero: carta.dataset.numero, 
        palo: carta.dataset.palo, 
        peso: carta.dataset.peso, 
        color: carta.dataset.color, 
        colorhexa: carta.dataset.colorhexa,
        envido: carta.dataset.envido
    }
    let index = cartas_seleccionadas.findIndex(c => c.numero === card.numero && c.palo === card.palo)
    if (index !== -1) {
        cartas_seleccionadas.splice(index, 1)
        carta.classList.remove('seleccionada', 'ring-4', 'ring-green-800')
        carta.style.transform = 'translateY(0) scale(1)'
        sonidoBajar.play()
        toasty("Quitada", card.numero, card.palo, card.colorhexa)
    } else {
        if (cartas_seleccionadas.length < 3) {
            cartas_seleccionadas.push(card)
            carta.classList.add('seleccionada', 'ring-4', 'ring-green-800')
            carta.style.transform = 'translateY(-20px) scale(1.2)'
            carta.style.transition = 'transform 0.3s'
            sonidoSubir.play();
            toasty("Agregada", card.numero, card.palo, card.colorhexa)
        } else {
            sonidoWarning.play()
            Swal.fire("Ya tenes 3 cartas, quita alguna para poder elegir otra")
        }
    }
})

          document.getElementById("btn-reset").addEventListener("click", () =>{
            document.querySelectorAll('.carta.seleccionada').forEach(card =>{            
            card.classList.remove('seleccionada','ring-4', 'ring-green-800')
            card.style.transform = 'translateY(0) scale(1)'
            sonidoReset.play()
          })
          cartas_seleccionadas = []
           Toastify({
            text: `Todas las cartas fueron deseleccionadas. Vuelve a elegir 3`,
            duration: 1500,
            newWindow: true,
            gravity: "top",
            position: "right",
            stopOnFocus: true, 
            style: {
              background: "#000f",
              width: "15em",
              height: "8em",
              fontSize:"1.3rem",
              borderRadius:"1rem",
            },
            onClick: function(){}
          }).showToast()
        })
document.getElementById("btn-aceptar").addEventListener("click", () => {
  if (cartas_seleccionadas.length !== 3) {
    sonidoWarning.play();
    Swal.fire("Debes seleccionar exactamente 3 cartas")
    return
  }
  // alertas js

  // fin alertas js
  sessionStorage.setItem("cartas", JSON.stringify(cartas_seleccionadas))
  sessionStorage.setItem("mazo", JSON.stringify(mazo))

document.body.classList.add("fade-out")
setTimeout(() => {
  window.location.href = "cartasElegidas.html"
}, 200)
})

//fin render.js
mostrar_cartas(mazo,contenedor_de_cartas)
