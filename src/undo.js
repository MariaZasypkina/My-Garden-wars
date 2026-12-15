"use strict";
/* ================= Undo ================= */
function snapshot() {
  var tiles = [];
  S.tiles.forEach(function (t, k) {
    tiles.push([k, t.owner, t.occ ? JSON.parse(JSON.stringify(t.occ)) : null, t.weed, t.capital]);
  });
  return JSON.stringify({
    tiles: tiles,
    // The treasury is tied to the territory's composition (set of hexes), not to the capital:
    // capturing a capital changes the territory's capital, and tying to it lost money.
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
  // Money returns to the territory with the same set of hexes: after a capital capture
  // its position may have changed, so the capital is not the key.
  snap.money.forEach(function (m) {
    S.terrs.forEach(function (terr) {
      if (terr.owner === m[0] && terr.hexes.slice().sort().join(";") === m[1]) terr.money = m[2];
    });
  });
  // Capitals also return to the hexes from the snapshot instead of being chosen anew:
  // otherwise the victim's capital would remain a hex of the territory remnant instead of
  // the captured lair, and its treasury would be lost on undo.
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
