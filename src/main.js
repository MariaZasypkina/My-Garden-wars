"use strict";
/* ================= Events ================= */
document.getElementById("board").addEventListener("click", function (e) {
  var g = e.target.closest("[data-key]");
  if (g) onTileClick(g.getAttribute("data-key"));
});
document.getElementById("btnDomAccept").addEventListener("click", function () { resolveDominance(true); });
document.getElementById("btnDomDecline").addEventListener("click", function () { resolveDominance(false); });
document.getElementById("shopBuy").addEventListener("click", function (e) {
  var b = e.target.closest("[data-buy]"); if (!b || b.disabled) return;
  var kind = b.getAttribute("data-buy");
  S.buy = S.buy === kind ? null : kind;
  S.selUnit = null;
  renderAll();
});
document.getElementById("btnEndTurn").addEventListener("click", endTurn);
document.getElementById("btnUndo").addEventListener("click", undo);
/* Changing difficulty by itself does not start or reset the game: previously
   a click on any difficulty button, even the already selected one, immediately
   generated a new garden and erased the current match. Now difficulty is
   just a setting for the next garden, and only the "New garden" button
   creates a new garden. */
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
  // While a match is not finished, the first click only warns, and the second
  // resets the game: the button sits at the bottom of the page, where people go to read
  // the log and rules, and an accidental tap should not erase the match.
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

/* Guard against accidental page refresh via the pull-to-refresh gesture.
   The game lives only in memory, so a reload resets the match,
   and the refresh gesture is easy to trigger by accident: read the log and rules
   at the bottom of the page, pulled back to the top and tugged once too many. CSS
   overscroll-behavior does not cover this everywhere, so at the top of the page
   a downward finger movement is suppressed here. This does not interfere with
   normal scrolling: only a downward movement is suppressed when the page is already at the very top. */
var pullStartY = null;
document.addEventListener("touchstart", function (e) {
  pullStartY = e.touches.length === 1 ? e.touches[0].clientY : null;
}, { passive: true });
document.addEventListener("touchmove", function (e) {
  if (pullStartY === null || e.touches.length !== 1) return;
  if (e.target && e.target.closest && e.target.closest(".sheet-box")) return; // the panel with the log and rules has its own scrolling
  var dy = e.touches[0].clientY - pullStartY;
  if (window.scrollY <= 0 && dy > 0) e.preventDefault();
}, { passive: false });

newGame("normal");
