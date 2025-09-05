const player1Score = document.getElementById("player1Score");
const player2Score = document.getElementById("player2Score");
const player1 = document.getElementById("player1")
const player2 = document.getElementById("player2")
const menos1player1 = document.getElementById("resta1");
const menos1player2 = document.getElementById("resta2");
const scoreboardP1 = document.getElementById("scoreboardP1")
const scoreboardP2 = document.getElementById("scoreboardP2")
const box1 = document.getElementById("box1")
const box2 = document.getElementById("box2")
const box3 = document.getElementById("box3")
const boxP1 = [box1, box2, box3]
const box1_2 = document.getElementById("box1_2")
const box2_2= document.getElementById("box2_2")
const box3_2 = document.getElementById("box3_2")
const boxP2 = [box1_2, box2_2, box3_2]

const fosforos = [
  {
    img: "../img/fosforo0.png",
    nro: 0,
  },
  {
    img: "../img/fosforo1.png",
    nro: 1,
  },
  {
    img: "../img/fosforo2.png",
    nro: 2,
  },
  {
    img: "../img/fosforo3.png",
    nro: 3,
  },
  {
    img: "../img/fosforo4.png",
    nro: 4,
  },
  {
    img: "../img/fosforo5.png",
    nro: 5,
  },


]
function actualizarFosforos(score, boxP) {
  boxP.forEach(b => b.src = fosforos[0].img);
  if (score <= 5) {
    boxP[0].src = fosforos[score].img;
  } else if (score <= 10) {
    boxP[0].src = fosforos[5].img;
    boxP[1].src = fosforos[score - 5].img;
  } else if (score <= 15) {
    boxP[0].src = fosforos[5].img;
    boxP[1].src = fosforos[5].img;
    boxP[2].src = fosforos[score - 10].img;
  } else if (score <= 20) {
    boxP[0].src = fosforos[score - 15].img;
  } else if (score <= 25) {
    boxP[0].src = fosforos[5].img;
    boxP[1].src = fosforos[score - 20].img;
  } else if (score <= 30) {
    boxP[0].src = fosforos[5].img;
    boxP[1].src = fosforos[5].img;
    boxP[2].src = fosforos[score - 25].img;
  }
}

function agregarFosforo(playerScore, boxP, player){
  if(parseInt(playerScore.innerHTML) < 30){
    playerScore.innerHTML = parseInt(playerScore.innerHTML) + 1;
  }
  let score = parseInt(playerScore.innerHTML);
  new Audio("../sounds/sumarfosforo.mp3").play();
  actualizarFosforos(score, boxP);
}

function menos1(pScore, boxP){
  if(pScore.innerHTML > 0){
    pScore.innerHTML = parseInt(pScore.innerHTML) - 1;
    new Audio("../sounds/quitarfosforo.mp3").play();
    actualizarFosforos(parseInt(pScore.innerHTML), boxP);
  }
}

function buenasYmalas(pScore, scoreboard){
  if(parseInt(pScore.innerHTML) > 15){
    scoreboard.classList.add("bg-green-400", "text-black");
    scoreboard.classList.remove("bg-red-500", "text-white");
  } else if(parseInt(pScore.innerHTML) <= 15){
    scoreboard.classList.add("bg-red-500", "text-white");
    scoreboard.classList.remove("bg-green-400", "text-black");
  }
}

scoreboardP1.addEventListener("click", function(){
  agregarFosforo(player1Score, boxP1, player1)
  buenasYmalas(player1Score, scoreboardP1)
})
scoreboardP2.addEventListener("click", function(){
  agregarFosforo(player2Score, boxP2, player2)
  buenasYmalas(player2Score, scoreboardP2)
})
menos1player1.addEventListener('click', function(){
  menos1(player1Score, boxP1)
  buenasYmalas(player1Score, scoreboardP1)
})
menos1player2.addEventListener('click', function(){
  menos1(player2Score, boxP2)
  buenasYmalas(player2Score, scoreboardP2)
})
const reset = document.getElementById("reset")
reset.addEventListener("click", function(){
  let seguro = confirm("¿Estás seguro que quieres reiniciar el marcador?")
  if(!seguro){
    return
  }
  else if(seguro){
    player1Score.innerHTML = "0"
    player2Score.innerHTML = "0"
    actualizarFosforos(0, boxP1)
    actualizarFosforos(0, boxP2)
    buenasYmalas(player1Score, scoreboardP1)
    buenasYmalas(player2Score, scoreboardP2)
  }
})