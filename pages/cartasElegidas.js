let params = new URLSearchParams(window.location.search);

if (params.has("cartas")) {
  let cartas = JSON.parse(params.get("cartas"));
  console.log("Cartas recibidas:", cartas);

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

    contenedor.appendChild(div);
  });
}
