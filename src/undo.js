"use strict";
/* ================= Отмена ================= */
function snapshot() {
  var tiles = [];
  S.tiles.forEach(function (t, k) {
    tiles.push([k, t.owner, t.occ ? JSON.parse(JSON.stringify(t.occ)) : null, t.weed, t.capital]);
  });
  return JSON.stringify({
    tiles: tiles,
    // Казна привязана к составу территории (набору клеток), а не к столице:
    // захват столицы меняет столицу территории, и привязка к ней теряла деньги.
    money: S.terrs.map(function (t) { return [t.owner, t.hexes.slice().sort().join(";"), t.money]; }),
    turn: S.turn,
    log: S.log.slice(0, 12)
  });
}
function pushUndo() {
  S.undoStack.push(snapshot());
  if (S.undoStack.length > 40) S.undoStack.shift();
}
function undo() {
  if (S.busy || S.over || !S.undoStack.length) return;
  var snap = JSON.parse(S.undoStack.pop());
  snap.tiles.forEach(function (row) {
    var t = tile(row[0]);
    t.owner = row[1]; t.occ = row[2]; t.weed = row[3];
  });
  computeTerrs();
  // Деньги возвращаются территории с тем же составом клеток: после захвата
  // столицы её положение могло смениться, поэтому столица не ключ.
  snap.money.forEach(function (m) {
    S.terrs.forEach(function (terr) {
      if (terr.owner === m[0] && terr.hexes.slice().sort().join(";") === m[1]) terr.money = m[2];
    });
  });
  // Столицы тоже возвращаются на клетки из снимка, а не выбираются заново:
  // иначе у жертвы столицей оставался бы гекс остатка территории, а не
  // захваченный замок, и его казна при отмене терялась.
  var capWanted = {};
  snap.tiles.forEach(function (row) { if (row[4]) capWanted[row[0]] = true; });
  S.tiles.forEach(function (t) { t.capital = false; });
  S.terrs.forEach(function (terr) {
    if (terr.orphan) { terr.capital = null; return; }
    var want = null;
    terr.hexes.forEach(function (h) { if (!want && capWanted[h]) want = h; });
    if (want) terr.capital = want;
    if (terr.capital) tile(terr.capital).capital = true;
  });
  S.turn = snap.turn; S.log = snap.log;
  S.sel = null; S.selUnit = null; S.buy = null; S.lastPlaced = null;
  renderAll();
}

