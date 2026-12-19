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

/* Pick the field shape that makes hexes as large as possible in the board
   area this screen actually gives us. A tall 10x18 field is right for a
   tall phone, but on a shorter screen (or with the app's bottom bar eating
   height) it would be squeezed by height and the hexes would come out
   smaller than the old wide field, so the shape adapts: same number of
   hexes either way, largest tappable hex wins. The shape is fixed for the
   whole match and re-picked for each new garden, so rotating or resizing
   mid-game never reshapes the board under the player; the SVG rescales. */
function pickBoardShape() {
  var card = document.querySelector(".board-card");
  var cw = card ? card.clientWidth : 0, ch = card ? card.clientHeight : 0;
  if (!cw || !ch) { // no layout yet: fall back to screen width alone
    if (window.innerWidth <= 640) { COLS = 10; ROWS = 18; } else { COLS = 13; ROWS = 14; }
    return;
  }
  var shapes = [[10, 18], [11, 17], [11, 16], [12, 15], [13, 14]];
  var best = null, bestHex = -1;
  shapes.forEach(function (s) {
    var vw = HEX * Math.sqrt(3) * (s[0] + 0.5) + HEX * 0.6;
    var vh = HEX * 1.5 * (s[1] - 1) + HEX * 2 + 4;
    var hexW = HEX * Math.sqrt(3) * Math.min(cw / vw, ch / vh);
    if (hexW > bestHex + 0.01) { bestHex = hexW; best = s; }
  });
  COLS = best[0]; ROWS = best[1];
}

function newGame(diffName) {
  pickBoardShape();
  var tiles = new Map();
  for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++)
    tiles.set(key(c, r), { owner: null, occ: null, weed: null, capital: false, terr: -1, outside: true, blocked: null });

  S = {
    tiles: tiles, terrs: [], turn: 1, diff: diffName || "normal",
    sel: null, selUnit: null, buy: null, over: false, busy: false,
    log: [], lastPlaced: null, undoStack: [], capitalPreference: null, order: null,
    // Early finish offers: win at 80% of the garden, surrender when under
    // 10% against one pest over 70%. Declining pushes the next offer five
    // percent further, so it does not nag every turn.
    nextVictoryAt: 80, nextSurrenderAt: 70, dominance: null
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
  // leftover hex goes to a side that is still short of its share, under the
  // same four-hex cap: it may join a neighboring territory only if the
  // joined territory stays within four hexes, and otherwise it is dealt as
  // a scattered single hex wherever it lies: an uneven deal is worse
  // than a scattered hex.
  // Seeding order is random and interleaved: factions take turns placing one
  // small cluster at a time, so no faction is always seeded last, when there
  // was already less free space, and eliminated first because of that.
  var perSide = Math.floor(playableSet.size / FACTIONS.length);
  // The seeded clusters deliberately sum to a few hexes less than the full
  // share: clusters that must tile the garden exactly almost never fit at
  // the tail, because the hexes left over late are the one-hex moats around
  // territories already placed, fragmented and banned for their own side.
  // Leaving slack lets every cluster fit, and the fill below deals the
  // remaining hexes per side under the same four-hex cap.
  var clusterTarget = Math.max(2, perSide - 4);
  var dealt = {};
  FACTIONS.forEach(function (f) { dealt[f.id] = 0; });
  function deal(k, fid) { var t = tiles.get(k); if (t && !t.owner) { t.owner = fid; dealt[fid]++; } }
  // Cluster sizes for one side: each 2 to 4, mostly 3 or 4, summing exactly
  // to clusterTarget. A size of 5 or more is never used.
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
  // Size of the territory that hex k would belong to if it were given to
  // fid: 1 plus the sizes of fid's distinct neighboring territories (a
  // territory touching the hex on two sides is counted once).
  function mergedSizeIf(k, fid) {
    var counted = new Set(), total = 1;
    neighbors(k).forEach(function (n) {
      var nt = tiles.get(n);
      if (!nt || nt.owner !== fid || counted.has(n)) return;
      var stack = [n]; counted.add(n);
      while (stack.length) {
        var cur = stack.pop(); total++;
        neighbors(cur).forEach(function (x) {
          var xt = tiles.get(x);
          if (xt && xt.owner === fid && !counted.has(x)) { counted.add(x); stack.push(x); }
        });
      }
    });
    return total;
  }
  // Same measure for a whole grown cluster that has not been dealt yet:
  // the cluster's own size plus fid's neighboring territories it touches.
  function clusterMergedSize(cl, fid) {
    var counted = new Set(), total = cl.size;
    cl.forEach(function (ck) {
      neighbors(ck).forEach(function (n) {
        var nt = tiles.get(n);
        if (!nt || nt.owner !== fid || counted.has(n)) return;
        var stack = [n]; counted.add(n);
        while (stack.length) {
          var cur = stack.pop(); total++;
          neighbors(cur).forEach(function (x) {
            var xt = tiles.get(x);
            if (xt && xt.owner === fid && !counted.has(x)) { counted.add(x); stack.push(x); }
          });
        }
      });
    });
    return total;
  }
  function tryPlaceCluster(fid, want, relaxed) {
    want = Math.min(want, perSide - dealt[fid]);
    if (want < 2) return false;
    var banned = new Set();
    tiles.forEach(function (t, k) {
      if (t.outside || t.blocked || t.owner) {
        banned.add(k);
        // Strict placement keeps a one-hex moat around this side's own
        // territories, so its clusters never touch. Relaxed placement drops
        // the moat but is only accepted when the merged territory stays
        // within four hexes (checked below).
        if (t.owner === fid && !relaxed) neighbors(k).forEach(function (n) { banned.add(n); });
      }
    });
    var tries = 0, placed = null;
    while (!placed && tries++ < 400) {
      var sk = key(rnd(COLS), rnd(ROWS));
      var skt = tiles.get(sk);
      if (!skt || skt.outside || skt.blocked || skt.owner) continue;
      if (banned.has(sk)) continue;
      var cl = growCluster(sk, want, banned);
      if (cl.size < want) continue;
      if (relaxed && clusterMergedSize(cl, fid) > 4) continue;
      placed = cl;
    }
    if (!placed) return false;
    placed.forEach(function (k) { if (dealt[fid] < perSide) deal(k, fid); });
    return true;
  }
  var sizesByFaction = {};
  var maxClusters = 0;
  FACTIONS.forEach(function (f) {
    sizesByFaction[f.id] = makeClusterSizes(clusterTarget);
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
  // placed gets more attempts before the leftover fill below runs: first
  // with smaller strict clusters (still not touching its own territories),
  // then with relaxed clusters that may touch its own territory when the
  // merged territory stays within four hexes. Only what is left after this
  // pass reaches the fill, so the fill stays small.
  seedOrder.forEach(function (f) {
    var guard = 0;
    while (clusterTarget - dealt[f.id] >= 2 && guard++ < 40) {
      var placedAny = false;
      for (var w1 = Math.min(4, clusterTarget - dealt[f.id]); w1 >= 2 && !placedAny; w1--)
        placedAny = tryPlaceCluster(f.id, w1, false);
      for (var w2 = Math.min(4, clusterTarget - dealt[f.id]); w2 >= 2 && !placedAny; w2--)
        placedAny = tryPlaceCluster(f.id, w2, true);
      if (!placedAny) break;
    }
  });
  // Fill every side up to its exact share with the leftover hexes, under the
  // same size rule as the seeding: a leftover hex may join a neighboring
  // territory of a side that is still short only when the joined territory
  // stays within four hexes, so the fill cannot grow or bridge territories
  // into big blocks. When no neighboring short side can take the hex within
  // four, it goes to a short side it does not touch, as a scattered single
  // hex. Only when every side still short would overflow past four does a
  // territory grow beyond that, and then by as little as possible: an
  // uneven deal is still worse than one oversized territory.
  var pending = [];
  tiles.forEach(function (t, k) { if (!t.owner && !t.outside && !t.blocked) pending.push(k); });
  shuffle(pending);
  // How many sides still short could take hex k without passing four hexes.
  function fillFeasible(k) {
    var n = 0;
    FACTIONS.forEach(function (f) {
      if (perSide - dealt[f.id] > 0 && mergedSizeIf(k, f.id) <= 4) n++;
    });
    return n;
  }
  var fillGuard = 0;
  while (pending.length && fillGuard++ < 200) {
    // Most constrained hex first: a hex that few short sides can take
    // within four hexes is dealt before its options disappear, because
    // every deal changes what the neighboring hexes can still do.
    var pickIdx = 0, pickFeas = Infinity;
    pending.forEach(function (k, i) {
      var feas = fillFeasible(k);
      if (feas < pickFeas) { pickFeas = feas; pickIdx = i; }
    });
    var fk = pending.splice(pickIdx, 1)[0];
    var best = null;
    FACTIONS.forEach(function (f) {
      var short = perSide - dealt[f.id];
      if (short <= 0) return;
      var ms = mergedSizeIf(fk, f.id);
      // Rank: growing past four hexes is the worst outcome; joining the
      // side's own small territory beats a scattered single; then the
      // largest shortfall wins, with a random tiebreak.
      var score = (ms > 4 ? 1000 + ms : 0) + (ms === 1 ? 10 : 0) - short * 0.01 + Math.random() * 0.001;
      if (!best || score < best.score) best = { fid: f.id, score: score };
    });
    if (!best) { pending.push(fk); break; } // no side is short: cannot happen, totals match
    deal(fk, best.fid);
  }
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
