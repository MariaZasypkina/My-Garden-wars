"use strict";
/* ================= Start of a side's turn =================
   Per Slay: stumps become weeds, weeds grow, a territory
   receives income and pays wages. Not enough coins: bankruptcy,
   all units of the territory die and become stumps, treasury is zero. */
function startTurn(owner) {
  var isPlayer = owner === "player";
  // 1) Stumps on this side's hexes become weeds.
  // No weeds grow on a capital, so a stump on it does not become a weed.
  S.tiles.forEach(function (t, k) {
    if (t.owner === owner && t.occ && t.occ.kind === "stump" && !t.capital) {
      t.occ = null;
      t.weed = isEdge(k) && neighbors(k).some(function (n) { return tile(n).weed === "oduv"; }) ? "oduv" : "pyrei";
    }
  });
  // 2) Weed growth on this side's territories.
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
  // 3) Income and wages for each territory separately.
  var totInc = 0, totWages = 0;
  terrsOf(owner).forEach(function (terr) {
    if (terr.orphan) {
      // A single hex with no treasury: its unit dies from unpaid wages.
      var h = terr.hexes[0], t = tile(h);
      if (t.occ && t.occ.kind === "unit") {
        t.occ = { kind: "stump" };
        if (isPlayer) logMsg("A cut-off gardener with no territory died: there is no one and nothing to pay wages from. A stump remains.", "bad");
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
      logMsg((isPlayer ? "One of your territories went bankrupt" : "A territory went bankrupt: " + faction(owner).plural.toLowerCase()) +
        ". Not enough coins for wages; units lost: " + dead + ".", "bad");
    }
  });
  if (isPlayer && totInc + totWages > 0)
    logMsg("Turn start: your territories earned +" + totInc + ", wages −" + totWages + ".");
  // 4) Units can act again.
  S.tiles.forEach(function (t) {
    if (t.owner === owner && t.occ && t.occ.kind === "unit") t.occ.moved = false;
  });
}
/* ================= End of turn and turn order =================
   The order of all five sides is chosen at random once, at the start of the game,
   and does not change afterwards. Pests after the player in the order move right
   after "End turn" is pressed; pests before the player move before
   the player's turn starts in the next round, in the same order. */
function orderText() {
  if (!S || !S.order) return "";
  return S.order.map(function (id) { return id === "player" ? "You" : faction(id).plural; }).join(" → ");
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
    logMsg("Round " + S.turn + ". The turn order is the same as at the start: " + orderText() + ".");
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
    showOverlay("The garden is all yours!", "All the pests were driven out in " + S.turn + " turns. The caterpillars, birds, raccoons and slugs went off to find an easier garden.");
  } else if (mine === 0) {
    S.over = true;
    showOverlay("The pests won", "You have no hexes left. No harm done: a new garden is one button away, and you already know the tricks.");
  }
}
function showOverlay(title, text) {
  document.getElementById("ovTitle").textContent = title;
  document.getElementById("ovText").textContent = text;
  document.getElementById("overlay").classList.add("show");
}

/* Early finish: nobody enjoys the mechanical mop-up once the outcome is
   settled. At 80% of the garden the player is offered the win; under 10%
   against a single pest over 70%, a surrender. The offer waits for the
   player's own turn (never interrupts the pests moving), and declining
   moves the next offer five percent further. Shares are of all playable
   hexes; puddles and boulders do not count. */
function boardShares() {
  var counts = {}, total = 0;
  FACTIONS.forEach(function (f) { counts[f.id] = tilesOf(f.id).length; total += counts[f.id]; });
  return { counts: counts, total: total || 1 };
}
function maybeOfferDominance() {
  if (!S || S.over || S.busy || S.dominance) return;
  var sh = boardShares();
  var mine = sh.counts.player / sh.total * 100;
  if (mine >= S.nextVictoryAt && mine < 100) {
    S.dominance = { kind: "victory", share: mine };
    document.getElementById("domTitle").textContent = "The garden is practically yours";
    document.getElementById("domText").textContent =
      "You hold " + Math.round(mine) + "% of the garden, and what is left of the pests is small scraps. " +
      "Take the win now, or keep playing and finish them off hex by hex?";
    document.getElementById("btnDomAccept").textContent = "Take the win";
    document.getElementById("btnDomDecline").textContent = "Keep playing";
    document.getElementById("dominanceOverlay").classList.add("show");
    return;
  }
  if (mine < 10 && mine > 0) {
    var worst = null, worstShare = 0;
    FACTIONS.forEach(function (f) {
      if (f.id === "player") return;
      var s = sh.counts[f.id] / sh.total * 100;
      if (s > worstShare) { worstShare = s; worst = f; }
    });
    if (worst && worstShare > S.nextSurrenderAt) {
      S.dominance = { kind: "surrender", share: mine, pest: worst, pestShare: worstShare };
      document.getElementById("domTitle").textContent = "This one looks lost";
      document.getElementById("domText").textContent =
        "You hold " + Math.round(mine) + "% of the garden, and the " + worst.plural.toLowerCase() +
        " hold " + Math.round(worstShare) + "%. Surrender and start a fresh garden, or fight on anyway?";
      document.getElementById("btnDomAccept").textContent = "Surrender";
      document.getElementById("btnDomDecline").textContent = "Fight on";
      document.getElementById("dominanceOverlay").classList.add("show");
    }
  }
}
function resolveDominance(accept) {
  var d = S.dominance;
  if (!d) return;
  S.dominance = null;
  document.getElementById("dominanceOverlay").classList.remove("show");
  if (!accept) {
    if (d.kind === "victory") {
      S.nextVictoryAt = Math.floor(d.share / 5) * 5 + 5;
      logMsg("You turned down the early win at " + Math.round(d.share) + "%. The offer will come back at " + S.nextVictoryAt + "%.");
    } else {
      S.nextSurrenderAt = Math.floor(d.pestShare / 5) * 5 + 5;
      logMsg("You refused to surrender. The offer will come back if the " + d.pest.plural.toLowerCase() + " pass " + S.nextSurrenderAt + "%.");
    }
    renderAll();
    return;
  }
  S.over = true;
  if (d.kind === "victory") {
    logMsg("You took the early win with " + Math.round(d.share) + "% of the garden.", "good");
    showOverlay("The garden is yours!",
      "The pests saw reason and cleared out with " + Math.round(100 - d.share) + "% of the garden still in their paws. " +
      "You held " + Math.round(d.share) + "% after " + S.turn + " turns, and that was plainly enough.");
  } else {
    logMsg("You surrendered with " + Math.round(d.share) + "% of the garden left.", "bad");
    showOverlay("The pests won",
      "You surrendered after " + S.turn + " turns, with " + Math.round(d.share) + "% of the garden left against the " +
      d.pest.plural.toLowerCase() + " at " + Math.round(d.pestShare) + "%. No harm done: a new garden is one button away.");
  }
  renderAll();
}
