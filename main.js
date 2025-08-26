let contenedor_de_cartas = document.getElementById("contenedor-de-cartas");

let palos = [
  {id:'oro', color:'bg-yellow-600'},
  {id:'copa', color:'bg-red-600'},
  {id:'espada', color:'bg-blue-600'},
  {id:'basto', color:'bg-green-600'}
];

let numeros_validos = [1,2,3,4,5,6,7,10,11,12];

function mostrar_cartas(contenedor_de_cartas, palos, numeros) {
  palos.forEach(palo => {
    // Crear contenedor para este palo
    let paloDiv = document.createElement('div');
    paloDiv.className = "mb-6";

    // Título del palo
    let titulo = document.createElement('h2');
    titulo.textContent = palo.id.toUpperCase();
    titulo.className = "text-xl text-white text-center mt-2 font-bold mb-2";
    paloDiv.appendChild(titulo);

    // Contenedor de cartas de este palo
    let cartasDiv = document.createElement('div');
    cartasDiv.className = "flex flex-wrap gap-2 justify-center items-center md:px-7";

    // Crear cartas de este palo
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

      // Evento para seleccionar
      cardEl.addEventListener('click', () => {
        cardEl.classList.toggle('ring-4');
        cardEl.classList.toggle('ring-green-800');
        console.log(`Carta seleccionada: ${num} de ${palo.id}`);
    });

      cartasDiv.appendChild(cardEl);
    });

    paloDiv.appendChild(cartasDiv);
    contenedor_de_cartas.appendChild(paloDiv);
  });
}
mostrar_cartas(contenedor_de_cartas, palos, numeros_validos);


