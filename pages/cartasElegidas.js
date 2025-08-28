let params = new URLSearchParams(window.location.search); 
let cartas = JSON.parse(sessionStorage.getItem("cartas"));
let mazo = JSON.parse(sessionStorage.getItem("mazo"));
let contenedor = document.getElementById("cartas-seleccionadas");
cartas.forEach(carta => {
  let div = document.createElement("div");
  div.className = `border rounded-lg w-20 h-32 p-2 flex flex-col ${carta.color} text-white`
    div.innerHTML = `
      <div class="flex justify-between font-bold ">
        <span>${carta.numero}</span>
      </div>
      <div class="flex-1 flex items-center justify-center text-lg">
        ${carta.palo.toUpperCase()}
      </div>
      <div class="flex justify-end font-bold">
        <span>${carta.numero}</span>
      </div>`;
    console.log(carta.peso);
    div.addEventListener('click', () =>{
      mostrar_cartas(mazo,carta.peso)
    })
    contenedor.appendChild(div);
    
  });

let palos = [
  {id:'oro', color:'bg-yellow-600'},
  {id:'copa', color:'bg-red-600'},
  {id:'espada', color:'bg-blue-600'},
  {id:'basto', color:'bg-green-600'}
];
let contenedor_de_cartas = document.getElementById("contenedor-de-cartas");
function mostrar_cartas(cartas, peso){
  contenedor_de_cartas.innerHTML = "";
  palos.forEach(palo => {
    let paloDiv = document.createElement('div');
    paloDiv.className = "mb-6";
    let titulo = document.createElement('h2');
    titulo.textContent = palo.id.toUpperCase();
    titulo.className = "text-xl text-white text-center mt-2 font-bold mb-2";
    paloDiv.appendChild(titulo);
    let cartasDiv = document.createElement('div');
    cartasDiv.className = "flex flex-wrap gap-2 justify-center items-center md:px-7";
       cartas
      .filter(c => c.palo === palo.id && c.peso <= peso)
      .sort((a, b) => b.peso - a.peso)
      .forEach(num => {
        if(peso === 0){
          let cardEl = document.createElement('div');
          cardEl.className = `border rounded-lg w-20 h-32 p-2 flex flex-col ${num.color}`;
          cardEl.innerHTML = `
            <div class="flex justify-between text-white font-bold">
              <span>No le gana a ninguna</span>
            </div>`;
          cartasDiv.appendChild(cardEl);
        }
        else if(num.peso < peso){
          let cardEl = document.createElement('div');
          cardEl.className = `border rounded-lg w-20 h-32 p-2 flex flex-col ${num.color}`;
          cardEl.innerHTML = `
            <div class="flex justify-between text-white font-bold">
              <span>${num.numero}</span>
            </div>
            <div class="flex-1 flex items-center text-center justify-center text-lg text-white">
              ${num.palo.toUpperCase()}
            </div>
            <div class="flex justify-end text-white font-bold">
              <span>${num.numero}</span>
            </div>`;
          cartasDiv.appendChild(cardEl);
        }
      });
    paloDiv.appendChild(cartasDiv);
    contenedor_de_cartas.appendChild(paloDiv);
  });
}
document.getElementById("btn-tantos").addEventListener("click", () => {
  //conseguir enviar los tantos
  sessionStorage.setItem("cartas", JSON.stringify());
  window.location.href = "#";
});
