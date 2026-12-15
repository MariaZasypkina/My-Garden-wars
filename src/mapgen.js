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
  var puddleClusters = 3 + rnd(2);
  var idxB = 0;
  for (var pc = 0; pc < puddleClusters; pc++) {
    while (idxB < shapeArr.length && blockedMap[shapeArr[idxB]]) idxB++;
    if (idxB >= shapeArr.length) break;
    var pSeed = shapeArr[idxB++];
    var pCluster = growCluster(pSeed, 2 + rnd(2), new Set(Object.keys(blockedMap)));
    pCluster.forEach(function (k) { if (shape.has(k)) blockedMap[k] = "water"; });
  }
  var rockCount = 4 + rnd(2);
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
  // Fair deal, step one: the playable count must divide evenly among the five
  // sides, so trim the excess (at most four hexes) off the shape. A hex is only
  // trimmed when the rest of the garden stays in one piece.
  var excess = playableSet.size % FACTIONS.length;
  while (excess > 0) {
    function pdeg(k) { var n = 0; neighbors(k).forEach(function (x) { if (playableSet.has(x)) n++; }); return n; }
    var cands = Array.from(playableSet);
    cands.sort(function (a, b) { return pdeg(a) - pdeg(b); });
    var trimmed = false;
    for (var ci = 0; ci < cands.length; ci++) {
      var restSet = new Set(playableSet); restSet.delete(cands[ci]);
      if (largestComponent(restSet).size === restSet.size) { playableSet = restSet; trimmed = true; break; }
    }
    if (!trimmed) break;
    excess--;
  }
  tiles.forEach(function (t, k) {
    if (playableSet.has(k)) { t.outside = false; t.blocked = null; }
    else if (blockedMap[k] && neighbors(k).some(function (n) { return playableSet.has(n); })) { t.outside = false; t.blocked = blockedMap[k]; }
    else { t.outside = true; t.blocked = null; }
  });

  // Fair deal: every side gets exactly the same number of hexes, no exceptions.
  // The playable count was trimmed above to a multiple of five, and the deal
  // never gives a side more than its share. First, many small territories per
  // side are seeded as clusters of 2 to 4 hexes, mostly 3 or 4, scattered
  // across the garden so that a side's own territories do not touch each
  // other: the opening game is about joining them up cleverly. Then every
  // leftover hex goes to a side that is still short of its share, preferably
  // a neighboring one. A leftover hex whose neighbors are all full is dealt
  // as a scattered single hex wherever it lies: an uneven deal is worse
  // than a scattered hex.
  // Seeding order is random and interleaved: factions take turns placing one
  // small cluster at a time, so no faction is always seeded last, when there
  // was already less free space, and eliminated first because of that.
  var perSide = Math.floor(playableSet.size / FACTIONS.length);
  var dealt = {};
  FACTIONS.forEach(function (f) { dealt[f.id] = 0; });
  function deal(k, fid) { var t = tiles.get(k); if (t && !t.owner) { t.owner = fid; dealt[fid]++; } }
  // Cluster sizes for one side: each 2 to 4, mostly 3 or 4, summing exactly
  // to perSide. A size of 5 or more is never used.
  function makeClusterSizes(total) {
    var sizes = [], rest = total;
    while (rest > 0) {
      if (rest <= 4) { sizes.push(rest); break; }
      if (rest === 5) { sizes.push(3); rest -= 3; continue; }
      if (rest === 6) { sizes.push(3); rest -= 3; continue; }
      var roll = Math.random();
      var pick = roll < 0.55 ? 4 : roll < 0.92 ? 3 : 2;
      if (rest - pick === 1) pick -= 1;
      if (rest - pick === 5 && pick === 2) pick = 3;
      sizes.push(pick); rest -= pick;
    }
    return shuffle(sizes);
  }
  function tryPlaceCluster(fid, want) {
    want = Math.min(want, perSide - dealt[fid]);
    if (want < 2) return false;
    var banned = new Set();
    tiles.forEach(function (t, k) {
      if (t.outside || t.blocked || t.owner) {
        banned.add(k);
        if (t.owner === fid) neighbors(k).forEach(function (n) { banned.add(n); });
      }
    });
    var tries = 0, placed = null;
    while (!placed && tries++ < 400) {
      var sk = key(rnd(COLS), rnd(ROWS));
      var skt = tiles.get(sk);
      if (!skt || skt.outside || skt.blocked || skt.owner) continue;
      if (banned.has(sk)) continue;
      var cl = growCluster(sk, want, banned);
      if (cl.size >= want) placed = cl;
    }
    if (!placed) return false;
    placed.forEach(function (k) { if (dealt[fid] < perSide) deal(k, fid); });
    return true;
  }
  var sizesByFaction = {};
  var maxClusters = 0;
  FACTIONS.forEach(function (f) {
    sizesByFaction[f.id] = makeClusterSizes(perSide);
    if (sizesByFaction[f.id].length > maxClusters) maxClusters = sizesByFaction[f.id].length;
  });
  var seedOrder = shuffle(FACTIONS.slice());
  for (var ci2 = 0; ci2 < maxClusters; ci2++) {
    seedOrder.forEach(function (f) {
      var size = sizesByFaction[f.id][ci2];
      if (size) tryPlaceCluster(f.id, size);
    });
  }
  // Second seeding pass: any side still short because a cluster could not be
  // placed gets more attempts with smaller clusters before the leftover fill
  // below is allowed to merge hexes into neighbouring territories.
  seedOrder.forEach(function (f) {
    var guard = 0;
    while (perSide - dealt[f.id] >= 2 && guard++ < 12) {
      if (!tryPlaceCluster(f.id, Math.min(4, perSide - dealt[f.id]))) break;
    }
  });
  // Fill every side up to its exact share with the leftover hexes: a hex goes
  // to a neighboring side that is still short, the shortest one first.
  var pending = [];
  tiles.forEach(function (t, k) { if (!t.owner && !t.outside && !t.blocked) pending.push(k); });
  shuffle(pending);
  var progress = true;
  while (pending.length && progress) {
    progress = false;
    var restPending = [];
    pending.forEach(function (k) {
      var candIds = [];
      neighbors(k).forEach(function (n) {
        var nt = tiles.get(n);
        if (nt && nt.owner && dealt[nt.owner] < perSide && candIds.indexOf(nt.owner) < 0) candIds.push(nt.owner);
      });
      if (!candIds.length) { restPending.push(k); return; }
      shuffle(candIds);
      candIds.sort(function (a, b) { return (perSide - dealt[b]) - (perSide - dealt[a]); });
      deal(k, candIds[0]);
      progress = true;
    });
    pending = restPending;
  }
  // Scattered singles: pockets whose neighbors are all full still go to the
  // side with the largest shortfall, wherever on the board they lie.
  pending.forEach(function (k) {
    var bestId = null, bestDef = 0;
    FACTIONS.forEach(function (f) {
      var d = perSide - dealt[f.id];
      if (d > bestDef) { bestDef = d; bestId = f.id; }
    });
    if (bestId) deal(k, bestId);
  });
  // Safety net: a playable hex nobody could take leaves the board instead of
  // breaking the equal deal (not expected to happen).
  tiles.forEach(function (t) { if (!t.owner && !t.outside && !t.blocked) t.outside = true; });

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
  logMsg("The garden is split evenly between you and four pests: everyone starts with exactly the same number of hexes, " + perSide + " each, dealt as many small scattered territories of 2 to 4 hexes that do not touch their own side's other territories, even if a few leftover hexes end up as scattered singles. Join yours up cleverly before the pests join theirs. A territory's gold depends on its size: 5 coins per hex, so the smallest two-hex territory starts with 10, just enough for one gardener. No gardeners are handed out at the start; they are bought. Puddles and boulders are impassable and cannot be captured. Good luck!", "good");
  pushUndo();
  renderAll();
}
