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
/* Выбор сложности сам по себе игру не начинает и не сбрасывает: раньше
   щелчок по любой кнопке сложности, даже по уже выбранной, тут же
   генерировал новый сад и стирал текущую партию. Теперь сложность это
   просто настройка следующего сада, а новый сад создаёт только кнопка
   «Сгенерировать сад». */
document.getElementById("diffSeg").addEventListener("click", function (e) {
  var b = e.target.closest("[data-diff]"); if (!b) return;
  document.querySelectorAll("#diffSeg button").forEach(function (x) { x.classList.toggle("on", x === b); });
  disarmNewGame();
});
var newArmTimer = null;
function disarmNewGame() {
  var btn = document.getElementById("btnNew");
  if (newArmTimer) { clearTimeout(newArmTimer); newArmTimer = null; }
  if (btn.classList.contains("armed")) {
    btn.classList.remove("armed");
    btn.textContent = btn.getAttribute("data-label") || "New garden";
  }
}
document.getElementById("btnNew").addEventListener("click", function () {
  var btn = document.getElementById("btnNew");
  // Пока партия не окончена, первый щелчок только предупреждает, а второй
  // уже сбрасывает игру: кнопка стоит внизу страницы, куда идут читать
  // журнал и правила, и случайное касание не должно стирать партию.
  var inProgress = S && !S.over && (S.turn > 1 || S.undoStack.length > 1);
  if (inProgress && !btn.classList.contains("armed")) {
    btn.setAttribute("data-label", btn.textContent);
    btn.classList.add("armed");
    btn.textContent = "Game in progress. Tap again to discard it and start a new garden";
    newArmTimer = setTimeout(disarmNewGame, 5000);
    return;
  }
  disarmNewGame();
  var on = document.querySelector("#diffSeg button.on");
  document.getElementById("overlay").classList.remove("show");
  newGame(on ? on.getAttribute("data-diff") : "normal");
});
document.getElementById("btnAgain").addEventListener("click", function () {
  document.getElementById("overlay").classList.remove("show");
  var on = document.querySelector("#diffSeg button.on");
  newGame(on ? on.getAttribute("data-diff") : "normal");
});
document.getElementById("btnInfo").addEventListener("click", function () {
  document.getElementById("infoSheet").classList.add("show");
});
document.getElementById("btnInfoClose").addEventListener("click", function () {
  document.getElementById("infoSheet").classList.remove("show");
});
document.getElementById("infoSheet").addEventListener("click", function (e) {
  if (e.target === this) this.classList.remove("show");
});
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") {
    document.getElementById("infoSheet").classList.remove("show");
    S.buy = null; S.selUnit = null; renderAll();
  }
});

/* Защита от случайного обновления страницы жестом «потянуть вниз».
   Игра хранится только в памяти, поэтому перезагрузка сбрасывает партию,
   а жест обновления легко сделать случайно: прочитал журнал и правила
   внизу страницы, потянул обратно наверх и дёрнул лишний раз. CSS
   overscroll-behavior это закрывает не везде, поэтому наверху страницы
   тянущее вниз движение пальца глушится здесь. Обычной прокрутке это не
   мешает: глушится только движение вниз, когда страница уже в самом верху. */
var pullStartY = null;
document.addEventListener("touchstart", function (e) {
  pullStartY = e.touches.length === 1 ? e.touches[0].clientY : null;
}, { passive: true });
document.addEventListener("touchmove", function (e) {
  if (pullStartY === null || e.touches.length !== 1) return;
  if (e.target && e.target.closest && e.target.closest(".sheet-box")) return; // у панели с журналом и правилами своя прокрутка
  var dy = e.touches[0].clientY - pullStartY;
  if (window.scrollY <= 0 && dy > 0) e.preventDefault();
}, { passive: false });

newGame("normal");
