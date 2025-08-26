let contenedor_de_cartas = document.getElementById("contenedor-de-cartas")
let palos = [
    {id:'oro', color:'bg-yellow-600'},
    {id:'copa', color:'bg-red-600'},
    {id:'espada', color:'bg-blue-600'},
    {id:'basto', color:'bg-green-600'}
]
numeros_validos = [1,2,3,4,5,6,7,10,11,12]
function crear_mazo(numeros, palos){
    mazo = []
    palos.forEach(p =>(numeros.forEach(num => {
        carta = {id: num, palo: p}
        mazo.push(carta)
    })))
    return mazo
}
mazo = (crear_mazo(numeros_validos, palos)) //Mazo creado

let cartas_especiales = [
]

function mostrar_cartas(contenedor_de_cartas){
    contenedor_de_cartas.innerHTML += `<p class="text-white">dsadas<p/>`
}
mostrar_cartas(contenedor_de_cartas)