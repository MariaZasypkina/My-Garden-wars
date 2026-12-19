"use strict";
/* ================= Saving the game (PWA version only) =================
   This file exists only in the repository, not in the Muse Space: a static
   page cannot store state, but an installed web app can. The game is
   written to localStorage after every change and restored on load, so
   closing and reopening the app does not reset the game. All storage
   access is wrapped in try/catch: unavailable storage must never break
   the game. The board shape varies with the screen (wide 13x14 on a
   desktop, tall shapes on phones), so the save carries its own
   dimensions and a saved game always restores in the shape it was
   played in, whatever shape the current screen would pick for a new
   garden. Saves from before variable shapes have no dimensions and
   were always 13x14. */
(function () {
  var KEY = "garden-wars-save-v1";
  var FACTION_IDS = FACTIONS.map(function (f) { return f.id; });

  function serialize() {
    var tiles = [];
    S.tiles.forEach(function (t, k) {
      tiles.push([k, t.owner, t.occ ? JSON.parse(JSON.stringify(t.occ)) : null,
                  t.weed, t.capital ? 1 : 0, t.outside ? 1 : 0, t.blocked]);
    });
    return {
      v: 1,
      cols: COLS,
      rows: ROWS,
      diff: S.diff,
      turn: S.turn,
      nextVictoryAt: S.nextVictoryAt,
      nextSurrenderAt: S.nextSurrenderAt,
      order: S.order ? S.order.slice() : null,
      sel: S.sel,
      selUnit: S.selUnit,
      buy: S.buy,
      lastPlaced: S.lastPlaced,
      log: S.log.slice(0, 60),
      tiles: tiles,
      terrs: S.terrs.map(function (t) {
        return [t.owner, t.hexes.slice(), t.money, t.capital];
      }),
      undoStack: S.undoStack.slice(-40)
    };
  }

  function saveNow() {
    try {
      if (!S || S.busy) return; // never save during the pests' turn
      if (S.over) { localStorage.removeItem(KEY); return; }
      localStorage.setItem(KEY, JSON.stringify(serialize()));
    } catch (e) { /* storage unavailable: the game continues without saving */ }
  }

  function validOcc(o) {
    if (o === null) return true;
    if (!o || typeof o !== "object") return false;
    if (o.kind === "scarecrow" || o.kind === "stump") return true;
    return o.kind === "unit" && o.level >= 1 && o.level <= 4;
  }

  function restore(data) {
    if (!data || data.v !== 1) return false;
    if (!DIFFS[data.diff]) return false;
    if (!(data.turn >= 1) || Math.floor(data.turn) !== data.turn) return false;
    if (!Array.isArray(data.order) || data.order.length !== FACTION_IDS.length) return false;
    var seenOrder = {};
    for (var i = 0; i < data.order.length; i++) {
      if (FACTION_IDS.indexOf(data.order[i]) < 0 || seenOrder[data.order[i]]) return false;
      seenOrder[data.order[i]] = true;
    }
    if (!Array.isArray(data.tiles) || !Array.isArray(data.terrs) || !Array.isArray(data.log)) return false;
    // Board dimensions: the save's own, so the game restores in the shape
    // it was played in. Older saves carry none and were always 13x14.
    var cols = data.cols, rows = data.rows;
    function saneDim(n) { return typeof n === "number" && Math.floor(n) === n && n >= 5 && n <= 30; }
    if (!saneDim(cols) || !saneDim(rows)) {
      if (data.tiles.length === 13 * 14) { cols = 13; rows = 14; }
      else if (data.tiles.length === COLS * ROWS) { cols = COLS; rows = ROWS; }
      else return false;
    }
    if (data.tiles.length !== cols * rows) return false;

    var tiles = new Map();
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++)
      tiles.set(key(c, r), { owner: null, occ: null, weed: null, capital: false, terr: -1, outside: true, blocked: null });
    for (var j = 0; j < data.tiles.length; j++) {
      var row = data.tiles[j];
      if (!Array.isArray(row) || row.length !== 7) return false;
      var t = tiles.get(row[0]);
      if (!t) return false;
      if (row[1] !== null && FACTION_IDS.indexOf(row[1]) < 0) return false;
      if (!validOcc(row[2])) return false;
      if (row[3] !== null && row[3] !== "pyrei" && row[3] !== "oduv") return false;
      if (row[6] !== null && row[6] !== "water" && row[6] !== "rock") return false;
      t.owner = row[1];
      t.occ = row[2] ? JSON.parse(JSON.stringify(row[2])) : null;
      t.weed = row[3];
      t.capital = !!row[4];
      t.outside = !!row[5];
      t.blocked = row[6];
    }
    // The player and at least one pest must be on the board, otherwise the
    // game is already over or the save is corrupt.
    var counts = {};
    tiles.forEach(function (t) { if (t.owner) counts[t.owner] = (counts[t.owner] || 0) + 1; });
    if (!counts.player) return false;
    var foes = 0;
    FACTION_IDS.forEach(function (id) { if (id !== "player") foes += counts[id] || 0; });
    if (!foes) return false;

    var oldTerrs = [];
    for (var m = 0; m < data.terrs.length; m++) {
      var tr = data.terrs[m];
      if (!Array.isArray(tr) || tr.length !== 4) return false;
      if (FACTION_IDS.indexOf(tr[0]) < 0 || !Array.isArray(tr[1]) || !(tr[2] >= 0)) return false;
      oldTerrs.push({
        owner: tr[0], hexes: tr[1].slice(), set: new Set(tr[1]),
        money: tr[2], capital: tr[3], orphan: tr[1].length < 2
      });
    }

    // All validation passed: only now switch the board dimensions to the
    // saved shape, so a rejected save never reshapes the fresh game that
    // main.js already started for this screen.
    COLS = cols; ROWS = rows;
    S = {
      tiles: tiles, terrs: oldTerrs, turn: data.turn, diff: data.diff,
      sel: null, selUnit: null, buy: null, over: false, busy: false,
      nextVictoryAt: (typeof data.nextVictoryAt === "number" &&
                      data.nextVictoryAt >= 80 && data.nextVictoryAt <= 100)
                     ? data.nextVictoryAt : 80,
      nextSurrenderAt: (typeof data.nextSurrenderAt === "number" &&
                        data.nextSurrenderAt >= 70 && data.nextSurrenderAt <= 100)
                       ? data.nextSurrenderAt : 70,
      dominance: null,
      log: data.log.filter(function (e) { return e && typeof e.text === "string"; })
                    .map(function (e) { return { text: e.text, cls: e.cls || "" }; }),
      lastPlaced: null,
      undoStack: Array.isArray(data.undoStack)
        ? data.undoStack.filter(function (s) { return typeof s === "string"; }).slice(-40)
        : [],
      capitalPreference: null, order: data.order.slice()
    };
    computeTerrs();
    // Treasuries and capitals come back exactly as saved, the same way as
    // with undo: treasury by territory composition, capital by hex.
    var moneyByHexes = {};
    oldTerrs.forEach(function (t) {
      moneyByHexes[t.owner + "|" + t.hexes.slice().sort().join(";")] = t.money;
    });
    var capWanted = {};
    data.tiles.forEach(function (row) { if (row[4]) capWanted[row[0]] = true; });
    S.tiles.forEach(function (t) { t.capital = false; });
    S.terrs.forEach(function (terr) {
      var mk = terr.owner + "|" + terr.hexes.slice().sort().join(";");
      if (mk in moneyByHexes) terr.money = moneyByHexes[mk];
      if (terr.orphan) { terr.capital = null; return; }
      var want = null;
      terr.hexes.forEach(function (h) { if (!want && capWanted[h]) want = h; });
      if (want) terr.capital = want;
      if (terr.capital) tile(terr.capital).capital = true;
    });
    // Restore the selection only if it still makes sense.
    if (data.sel && tile(data.sel)) S.sel = data.sel;
    if (data.selUnit && tile(data.selUnit)) {
      var su = tile(data.selUnit);
      if (su.owner === "player" && su.occ && su.occ.kind === "unit" && !su.occ.moved) S.selUnit = data.selUnit;
    }
    if (data.buy === "unit" || data.buy === "scarecrow") S.buy = data.buy;
    if (data.lastPlaced && tile(data.lastPlaced)) S.lastPlaced = data.lastPlaced;
    return true;
  }

  // main.js has already started a new game; if a valid save exists,
  // replace it with the saved one. A corrupt or finished save is discarded.
  var restored = false;
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) {
      restored = restore(JSON.parse(raw));
      if (!restored) localStorage.removeItem(KEY);
    }
  } catch (e) {
    try { localStorage.removeItem(KEY); } catch (e2) { /* no big deal */ }
  }

  // The difficulty buttons should show the current game's difficulty.
  try {
    document.querySelectorAll("#diffSeg button").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-diff") === S.diff);
    });
  } catch (e) { /* cosmetic, not critical */ }

  // Save after every re-render: every state change in the game ends with
  // renderAll, and a new game (the New garden and Play again buttons)
  // overwrites the save with the fresh game.
  var origRenderAll = renderAll;
  renderAll = function () {
    origRenderAll();
    saveNow();
  };
  try {
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") saveNow();
    });
    window.addEventListener("pagehide", saveNow);
  } catch (e) { /* not critical */ }

  if (restored) renderAll();
  else saveNow(); // a fresh game is saved too: close and reopen, same garden
})();
