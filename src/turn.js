"use strict";
/* ================= Начало хода стороны =================
   По Slay: пеньки становятся сорняками, сорняки растут, территория
   получает доход и платит жалованье. Не хватило монет: банкротство,
   все юниты территории погибают и становятся пеньками, казна ноль. */
function startTurn(owner) {
  var isPlayer = owner === "player";
  // 1) Пеньки на клетках этой стороны становятся сорняками.
  // На столице сорняки не растут, поэтому пенёк на ней сорняком не становится.
  S.tiles.forEach(function (t, k) {
    if (t.owner === owner && t.occ && t.occ.kind === "stump" && !t.capital) {
      t.occ = null;
      t.weed = isEdge(k) && neighbors(k).some(function (n) { return tile(n).weed === "oduv"; }) ? "oduv" : "pyrei";
    }
  });
  // 2) Рост сорняков на территориях этой стороны.
  terrsOf(owner).forEach(function (terr) {
    terr.hexes.forEach(function (h) {
      var t = tile(h);
      if (t.occ || t.weed || t.capital) return;
      var pyrei = 0, oduv = 0;
      neighbors(h).forEach(function (n) {
        var w = tile(n).weed;
        if (w === "pyrei") pyrei++; else if (w === "oduv") oduv++;
      });
      if (pyrei >= 2 && Math.random() < 0.5) t.weed = "pyrei";
      else if (isEdge(h) && oduv >= 1 && Math.random() < 0.5) t.weed = "oduv";
    });
  });
  // 3) Доход и жалованье по каждой территории отдельно.
  var totInc = 0, totWages = 0;
  terrsOf(owner).forEach(function (terr) {
    if (terr.orphan) {
      // Одиночная клетка без казны: её юнит погибает от нехватки жалованья.
      var h = terr.hexes[0], t = tile(h);
      if (t.occ && t.occ.kind === "unit") {
        t.occ = { kind: "stump" };
        if (isPlayer) logMsg("Отрезанный садовник без территории погиб: жалованье платить некому и нечем. Остался пенёк.", "bad");
      }
      return;
    }
    var inc = terrIncome(terr), wages = terrWages(terr);
    terr.money += inc;
    totInc += inc; totWages += wages;
    if (terr.money >= wages) {
      terr.money -= wages;
    } else {
      var dead = 0;
      terr.hexes.forEach(function (hh) {
        var ht = tile(hh);
        if (ht.occ && ht.occ.kind === "unit") { ht.occ = { kind: "stump" }; dead++; }
      });
      terr.money = 0;
      logMsg((isPlayer ? "Банкротство вашей территории" : "Банкротство территории: " + faction(owner).plural.toLowerCase()) +
        ". Не хватило монет на жалованье, погибло юнитов: " + dead + ".", "bad");
    }
  });
  if (isPlayer && totInc + totWages > 0)
    logMsg("Начало хода: территории получили доход +" + totInc + ", жалованье −" + totWages + ".");
  // 4) Юниты снова могут действовать.
  S.tiles.forEach(function (t) {
    if (t.owner === owner && t.occ && t.occ.kind === "unit") t.occ.moved = false;
  });
}
/* ================= Конец хода и порядок ходов =================
   Порядок всех пяти сторон выбирается случайно один раз, в начале игры,
   и дальше не меняется. Вредители после игрока в порядке ходят сразу
   после нажатия «Завершить ход», вредители перед игроком ходят до
   начала хода игрока в следующем раунде, в том же порядке. */
function orderText() {
  if (!S || !S.order) return "";
  return S.order.map(function (id) { return id === "player" ? "Вы" : faction(id).plural; }).join(" → ");
}
function runFoesSeq(list, done) {
  var idx = 0;
  function step() {
    if (S.over) { S.busy = false; renderAll(); if (done) done(true); return; }
    if (idx < list.length) {
      var fid = list[idx++];
      if (tilesOf(fid).length) {
        startTurn(fid);
        aiPlay(fid);
        checkEnd();
        renderAll();
      }
      setTimeout(step, 420);
    } else if (done) done(false);
  }
  setTimeout(step, 350);
}
function beginPlayerTurn() {
  startTurn("player");
  S.undoStack = [];
  pushUndo();
  S.busy = false;
  checkEnd();
  renderAll();
}
function endTurn() {
  if (S.busy || S.over) return;
  S.busy = true; S.selUnit = null; S.buy = null;
  renderAll();
  if (!S.order) S.order = shuffle(FACTIONS.map(function (f) { return f.id; }));
  var after = S.order.slice(S.order.indexOf("player") + 1);
  runFoesSeq(after, function (stopped) {
    if (stopped || S.over) { S.busy = false; renderAll(); return; }
    S.turn++;
    logMsg("Раунд " + S.turn + ". Порядок ходов тот же, что в начале игры: " + orderText() + ".");
    var before = S.order.slice(0, S.order.indexOf("player"));
    runFoesSeq(before, function (stopped2) {
      if (stopped2 || S.over) { S.busy = false; renderAll(); return; }
      beginPlayerTurn();
    });
  });
}

function checkEnd() {
  if (S.over) return;
  var mine = tilesOf("player").length;
  var foes = 0;
  FACTIONS.forEach(function (f) { if (f.id !== "player") foes += tilesOf(f.id).length; });
  if (foes === 0) {
    S.over = true;
    showOverlay("Сад полностью ваш!", "Все вредители выгнаны за " + S.turn + " ходов. Гусеницы, птицы, еноты и слизни ушли искать сад попроще.");
  } else if (mine === 0) {
    S.over = true;
    showOverlay("Вредители победили", "У вас не осталось ни одной клетки. Ничего страшного: новый сад генерируется одной кнопкой, а приёмы вы уже знаете.");
  }
}
function showOverlay(title, text) {
  document.getElementById("ovTitle").textContent = title;
  document.getElementById("ovText").textContent = text;
  document.getElementById("overlay").classList.add("show");
}

