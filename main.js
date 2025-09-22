let contenedor_de_cartas = document.getElementById("contenedor-de-cartas");
window.addEventListener("DOMContentLoaded", () => {
  document.body.classList.add("loaded");
});
let palos = [
  {id:'oro', color:'bg-yellow-600', colorhexa:'#ca8a04'},
  {id:'copa', color:'bg-red-600', colorhexa:'#E53935'},
  {id:'espada', color:'bg-blue-600', colorhexa:'#2563EB'},
  {id:'basto', color:'bg-green-600', colorhexa:'#22C55E'}
];
let numeros_validos = [1,2,3,4,5,6,7,10,11,12];
let cartas_especiales = new Map([
  ["1-espada", 13],
  ["1-basto", 12],
  ["7-espada", 11],
  ["7-oro", 10]
]);
let cartas_comunes = {   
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
let envido = {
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
          }).showToast();
        }
let cartas_seleccionadas = [];
let mazo = [];
function mostrar_cartas(mazo,contenedor_de_cartas, palos, numeros) {
  palos.forEach(palo => {
    let paloDiv = document.createElement('div');
    paloDiv.className = "mb-6";
    let titulo = document.createElement('h2');
    titulo.textContent = palo.id.toUpperCase();
    titulo.className = "text-xl text-white text-center mt-2 font-bold mb-2";
    paloDiv.appendChild(titulo);
    let cartasDiv = document.createElement('div');
    cartasDiv.className = "flex flex-wrap gap-2 justify-center items-center md:px-7";
    numeros.forEach(num => {
      let cardEl = document.createElement('div');
      cardEl.className = `border rounded-lg w-20 h-32 p-2 flex flex-col ${palo.color}`;
      cardEl.innerHTML = `
        <div class="flex justify-between text-white font-bold">
          <span>${num}</span>
        </div>
        <div class="flex-1 flex items-center text-center justify-center text-lg text-white">
          ${palo.id.toUpperCase()}
        </div>
        <div class="flex justify-end text-white font-bold">
          <span>${num}</span>
        </div>`
      let clave = `${num}-${palo.id}`;
      let peso = cartas_especiales.has(clave) 
                  ? cartas_especiales.get(clave) 
                  : cartas_comunes[num];
      cardEl.dataset.peso = peso;
      mazo.push({ numero: num, palo: palo.id, peso: peso, color: palo.color, envido: envido[num] });
      cardEl.addEventListener('click', () => {
      cardEl.classList.toggle('ring-4');
      cardEl.classList.toggle('ring-green-800');
        let carta = { numero: num, palo: palo.id, peso: peso, color: palo.color,colorhexa:palo.colorhexa , envido: envido[num]};
        let index = cartas_seleccionadas.findIndex(c => c.numero === carta.numero && c.palo === carta.palo)
      
        if (index === -1) {
          if (cartas_seleccionadas.length < 3) {
          cartas_seleccionadas.push(carta);
          toasty("Agregada", carta.numero, carta.palo, carta.colorhexa)
          }
          else{
            alert("Ya tenes 3 cartas, quita alguna para poder elegir otra")
          }
          } else {
            cartas_seleccionadas.splice(index, 1);
            toasty("Quitada", carta.numero, carta.palo, carta.colorhexa)
          }
        });
        cartasDiv.appendChild(cardEl);
      });

    paloDiv.appendChild(cartasDiv);
    contenedor_de_cartas.appendChild(paloDiv);
  });
        document.getElementById("btn-reset").addEventListener("click", () =>{
          document.querySelectorAll('.ring-green-800').forEach(card =>{            
          card.classList.remove('ring-4', 'ring-green-800')
          console.log(card)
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
          }).showToast();
        })
};
document.getElementById("btn-aceptar").addEventListener("click", () => {
  if (cartas_seleccionadas.length !== 3) {
    alert("Debes seleccionar exactamente 3 cartas");
    return;
  }

  // Guardar en sessionStorage
  sessionStorage.setItem("cartas", JSON.stringify(cartas_seleccionadas));
  sessionStorage.setItem("mazo", JSON.stringify(mazo));

document.body.classList.add("fade-out");
setTimeout(() => {
  window.location.href = "cartasElegidas.html";
}, 200);
});
mostrar_cartas(mazo,contenedor_de_cartas, palos, numeros_validos);
