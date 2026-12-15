"use strict";
/* ================= Map generation ================= */
function growCluster(seed, size, banned) {
  var owned = new Set([seed]), frontier = neighbors(seed).filter(function (k) { return !banned.has(k); });
  while (owned.size < size && frontier.length) {
    var i = rnd(frontier.length), k = frontier.splice(i, 1)[0];
    if (owned.has(k) || banned.has(k)) continue;
    owned.add(k);
    neighbors(k).forEach(function (n) { if (!owned.has(n) && !banned.has(n) && frontier.indexOf(n) < 0) frontier.push(n); });
  }
  return owned;
}

function randomBlob(targetSize) {
  var seed = key(2 + rnd(COLS - 4), 2 + rnd(ROWS - 4));
  var owned = new Set([seed]);
  var frontier = neighbors(seed).slice();
  while (owned.size < targetSize && frontier.length) {
    var i = rnd(frontier.length), k = frontier.splice(i, 1)[0];
    if (owned.has(k)) continue;
    owned.add(k);
    neighbors(k).forEach(function (n) { if (!owned.has(n) && frontier.indexOf(n) < 0) frontier.push(n); });
  }
  return owned;
}
function largestComponent(cellSet) {
  var seen = new Set(), best = new Set();
  cellSet.forEach(function (start) {
    if (seen.has(start)) return;
    var comp = new Set(), stack = [start];
    seen.add(start);
    while (stack.length) {
      var cur = stack.pop(); comp.add(cur);
      neighbors(cur).forEach(function (n) {
        if (cellSet.has(n) && !seen.has(n)) { seen.add(n); stack.push(n); }
      });
    }
    if (comp.size > best.size) best = comp;
  });
  return best;
}

function newGame(diffName) {
  var tiles = new Map();
  for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++)
    tiles.set(key(c, r), { owner: null, occ: null, weed: null, capital: false, terr: -1, outside: true, blocked: null });

  S = {
    tiles: tiles, terrs: [], turn: 1, diff: diffName || "normal",
    sel: null, selUnit: null, buy: null, over: false, busy: false,
    log: [], lastPlaced: null, undoStack: [], capitalPreference: null, order: null
  };

  // Board shape: a fresh uneven outline each time, not a rectangle.
  var totalCells = COLS * ROWS;
  var shape = randomBlob(Math.round(totalCells * 0.88));
  // Puddles: 2-3 clusters of 1-3 hexes. Boulders: 3-4 single hexes.
  // These are impassable hexes: they cannot be captured, occupied, or passed through.
  var blockedMap = {};
  var shapeArr = shuffle(Array.from(shape));
  var puddleClusters = 2 + rnd(2);
  var idxB = 0;
  for (var pc = 0; pc < puddleClusters; pc++) {
    while (idxB < shapeArr.length && blockedMap[shapeArr[idxB]]) idxB++;
    if (idxB >= shapeArr.length) break;
    var pSeed = shapeArr[idxB++];
    var pCluster = growCluster(pSeed, 2 + rnd(2), new Set(Object.keys(blockedMap)));
    pCluster.forEach(function (k) { if (shape.has(k)) blockedMap[k] = "water"; });
  }
  var rockCount = 3 + rnd(2);
  for (var rc = 0; rc < rockCount; rc++) {
    while (idxB < shapeArr.length && blockedMap[shapeArr[idxB]]) idxB++;
    if (idxB >= shapeArr.length) break;
    blockedMap[shapeArr[idxB++]] = "rock";
  }
  // Playable hexes must remain a single connected area, otherwise part
  // of the garden would be cut off by a puddle and nobody could reach it.
  var playableSet = new Set();
  shape.forEach(function (k) { if (!blockedMap[k]) playableSet.add(k); });
  playableSet = largestComponent(playableSet);
  tiles.forEach(function (t, k) {
    if (playableSet.has(k)) { t.outside = false; t.blocked = null; }
    else if (blockedMap[k] && neighbors(k).some(function (n) { return playableSet.has(n); })) { t.outside = false; t.blocked = blockedMap[k]; }
    else { t.outside = true; t.blocked = null; }
  });

  // The whole garden is divided among five sides: three territories each of 5, 4 and 4 hexes.
  // Seeding order is random: previously raccoons were always seeded fourth,
  // when there was already less free space, and could be eliminated first because of that.
  var sizes = [5, 4, 4];
  shuffle(FACTIONS.slice()).forEach(function (f) {
    sizes.forEach(function (size) {
      var tries = 0, placed = null;
      while (!placed && tries++ < 300) {
        var sk = key(rnd(COLS), rnd(ROWS));
        var skt = tiles.get(sk);
        if (!skt || skt.outside || skt.blocked || skt.owner) continue;
        var banned = new Set();
        tiles.forEach(function (t, k) {
          if (t.outside || t.blocked || t.owner) {
            banned.add(k);
            if (t.owner === f.id) neighbors(k).forEach(function (n) { banned.add(n); });
          }
        });
        if (banned.has(sk)) continue;
        var cl = growCluster(sk, size, banned);
        if (cl.size >= Math.min(size, 4)) placed = cl;
      }
      if (placed) placed.forEach(function (k) { tiles.get(k).owner = f.id; });
    });
  });
  // Give remaining unclaimed playable hexes to neighbors; Slay has no neutral hexes.
  var guard = 0, left = true;
  while (left && guard++ < 30) {
    left = false;
    tiles.forEach(function (t, k) {
      if (t.owner || t.outside || t.blocked) return;
      left = true;
      var ns = neighbors(k).filter(function (n) { var nt = tiles.get(n); return nt && !nt.outside && !nt.blocked && nt.owner; });
      if (ns.length) t.owner = tiles.get(ns[rnd(ns.length)]).owner;
    });
  }
  // Isolated leftovers do not automatically go to the last faction.
  tiles.forEach(function (t) { if (!t.owner && !t.outside && !t.blocked) t.owner = FACTIONS[rnd(FACTIONS.length)].id; });

  computeTerrs();
  S.terrs.forEach(function (terr) {
    if (terr.orphan) return;
    // The treasury depends on the size of this specific territory: 5 coins per hex.
    // The smallest territory (2 hexes) gets 10 coins, just enough for
    // one gardener; a 3-hex territory gets 15, a 4-hex one 20, etc.
    terr.money = START_PER_CELL * terr.hexes.length;
  });
  // No units are handed out at the start to anyone: gardeners and pests are only bought.
  // Starting weeds: about 1/16 of playable hexes, like trees in Slay.
  var all = Array.from(tiles.keys()).filter(function (k) { var t = tiles.get(k); return !t.outside && !t.blocked; });
  shuffle(all);
  var weedCount = Math.round(all.length / 16);
  for (var i = 0; i < all.length && weedCount > 0; i++) {
    var wt = tiles.get(all[i]);
    if (wt.occ || wt.weed || wt.capital) continue;
    wt.weed = isEdge(all[i]) && Math.random() < 0.5 ? "oduv" : "pyrei";
    weedCount--;
  }
  // Select your first territory for purchases.
  var mine = terrsOf("player").filter(function (t) { return !t.orphan; });
  if (mine.length) S.sel = mine[0].capital;

  // The random turn order is chosen once, for the whole game: pests
  // whose turn comes before the player's make their first move right away, before the player.
  S.order = shuffle(FACTIONS.map(function (f) { return f.id; }));
  var pIdx0 = S.order.indexOf("player");
  S.order.slice(0, pIdx0).forEach(function (fid) {
    if (tilesOf(fid).length) { startTurn(fid); aiPlay(fid); }
  });
  checkEnd();

  logMsg("Turn order: " + orderText() + ". It was drawn at random once and stays the same all game.", "good");
  logMsg("The garden is split between you and four pests. A territory's gold depends on its size: 5 coins per hex, so the smallest two-hex territory starts with 10, just enough for one gardener. No gardeners are handed out at the start; they are bought. Puddles and boulders are impassable and cannot be captured. Good luck!", "good");
  pushUndo();
  renderAll();
}
