"use strict";
/* ================= События ================= */
document.getElementById("board").addEventListener("click", function (e) {
  var g = e.target.closest("[data-key]");
  if (g) onTileClick(g.getAttribute("data-key"));
});
document.getElementById("shopBuy").addEventListener("click", function (e) {
  var b = e.target.closest("[data-buy]"); if (!b || b.disabled) return;
  var kind = b.getAttribute("data-buy");
  S.buy = S.buy === kind ? null : kind;
  S.selUnit = null;
  renderAll();
});
document.getElementById("btnEndTurn").addEventListener("click", endTurn);
document.getElementById("btnUndo").addEventListener("click", undo);
document.getElementById("diffSeg").addEventListener("click", function (e) {
  var b = e.target.closest("[data-diff]"); if (!b) return;
  document.querySelectorAll("#diffSeg button").forEach(function (x) { x.classList.toggle("on", x === b); });
  document.getElementById("overlay").classList.remove("show");
  newGame(b.getAttribute("data-diff"));
});
document.getElementById("btnNew").addEventListener("click", function () {
  var on = document.querySelector("#diffSeg button.on");
  document.getElementById("overlay").classList.remove("show");
  newGame(on ? on.getAttribute("data-diff") : "normal");
});
document.getElementById("btnAgain").addEventListener("click", function () {
  document.getElementById("overlay").classList.remove("show");
  var on = document.querySelector("#diffSeg button.on");
  newGame(on ? on.getAttribute("data-diff") : "normal");
});
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") { S.buy = null; S.selUnit = null; renderAll(); }
});

newGame("normal");
