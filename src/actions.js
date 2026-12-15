"use strict";
/* ================= Захват клетки =================
   Общая механика для игрока и вредителей. После захвата территории
   пересчитываются: слияния и разрезания обрабатывает computeTerrs. */
function captureHex(fromKey, toKey) {
  var from = tile(fromKey), to = tile(toKey);
  var unit = from.occ, owner = from.owner;
  var victim = to.owner, victimOcc = to.occ, victimWasCapital = to.capital;
  var myTerrsBefore = terrsOf(owner).length;
  var victimTerrsBefore = terrsOf(victim).length;
  // Столица объединившейся территории: столица территории атакующего.
  var fromTerr = terrOf(fromKey);
  var attackerCapital = fromTerr && !fromTerr.orphan ? fromTerr.capital : null;
  // Наша фишка: при захвате именно столицы врага её казна переходит
  // захватившему, а не делится между остатками территории жертвы.
  var stolen = 0;
  if (victimWasCapital) {
    var victimTerr = terrOf(toKey);
    if (victimTerr && !victimTerr.orphan && victimTerr.money > 0) {
      stolen = victimTerr.money;
      victimTerr.money = 0;
    }
  }
  to.owner = owner; to.occ = unit; to.weed = null;
  from.occ = null;
  unit.moved = true;
  if (attackerCapital) S.capitalPreference = { owner: owner, capital: attackerCapital };
  computeTerrs();
  if (stolen > 0) {
    var newTerr = terrOf(toKey);
    if (newTerr && !newTerr.orphan) newTerr.money += stolen;
    else {
      var ats = terrsOf(owner).filter(function (t) { return !t.orphan; });
      ats.sort(function (a, b) { return b.hexes.length - a.hexes.length; });
      if (ats.length) ats[0].money += stolen;
    }
  }
  if (owner === "player") {
    var what = victimOcc && victimOcc.kind === "unit" ? "a " + faction(victim).units[victimOcc.level].toLowerCase()
      : victimOcc && victimOcc.kind === "scarecrow" ? "a scarecrow"
      : victimWasCapital ? "the lair" : "a hex";
    logMsg("Your " + faction("player").units[unit.level].toLowerCase() + " captured " + what +
      " from the " + faction(victim).plural.toLowerCase() + ".", "good");
    if (stolen > 0) logMsg("You took the enemy capital and seized its whole treasury for your territory.", "good");
    if (terrsOf(owner).length < myTerrsBefore) logMsg("Your territories merged; the gold is shared now, and the capital is the attacking territory's capital.", "good");
    if (terrsOf(victim).length > victimTerrsBefore) logMsg("The pest territory was cut into pieces; its gold was split between the pieces.", "good");
    if (!tilesOf(victim).length) logMsg(faction(victim).plural + " are driven out of the garden for good!", "good");
  } else if (victim === "player") {
    logMsg(faction(owner).plural + " captured one of your hexes" +
      (victimOcc && victimOcc.kind === "unit" ? ": your " + faction("player").units[victimOcc.level].toLowerCase() + " died" : "") +
      (victimOcc && victimOcc.kind === "scarecrow" ? ": the scarecrow was destroyed" : "") + ".", "bad");
    if (stolen > 0) logMsg(faction(owner).plural + " took your capital and seized its treasury: " + stolen + " coins.", "bad");
    if (terrsOf("player").length > victimTerrsBefore) logMsg("Your territory was cut into pieces. The cut-off part may go bankrupt.", "bad");
  }
}

/* Куда юнит может атаковать: клетки, соседние с его территорией, чужие,
   и только если его сила строго больше защиты клетки. */
function attackTargets(unitKey) {
  var t = tile(unitKey), terr = terrOf(unitKey), out = new Set();
  if (!t || !t.occ) return out;
  terr.hexes.forEach(function (h) {
    neighbors(h).forEach(function (n) {
      var nt = tile(n);
      if (!nt || nt.outside || nt.blocked) return;
      if (nt.owner !== t.owner && t.occ.level > defense(n)) out.add(n);
    });
  });
  return out;
}
/* ================= Действия игрока ================= */
function selectedTerr() {
  if (!S.sel) return null;
  var terr = terrOf(S.sel);
  return terr && terr.owner === "player" ? terr : null;
}

function doUnitAction(fromKey, toKey) {
  var from = tile(fromKey), to = tile(toKey), unit = from.occ;
  if (!unit || unit.kind !== "unit") return;
  if (!to || to.outside || to.blocked) {
    logMsg(to && to.blocked === "water" ? "That is a puddle: the hex is impassable; it cannot be occupied or captured." : to && to.blocked === "rock" ? "There is a boulder here: the hex is impassable; it cannot be occupied or captured." : "You can't go there.", "bad");
    renderAll(); return;
  }
  var terr = terrOf(fromKey);
  if (to.owner === "player" && terrOf(toKey) === terr) {
    // Внутри своей территории. На клетке столицы никто не стоит.
    if (to.capital) {
      logMsg("That is the capital hex: nobody stands on a capital, and units cannot move there.", "bad");
      renderAll(); return;
    }
    if (!to.occ) {
      pushUndo();
      to.occ = unit; from.occ = null;
      if (to.weed) {
        to.weed = null; unit.moved = true;
        logMsg("The " + faction("player").units[unit.level].toLowerCase() + " cleared a weed on its own hex. Its turn is spent.", "good");
        S.selUnit = null;
      } else {
        S.selUnit = toKey; // простое перемещение ход не тратит
      }
      S.sel = toKey; S.lastPlaced = toKey;
    } else if (to.occ.kind === "stump") {
      pushUndo();
      to.occ = unit; from.occ = null; unit.moved = true;
      logMsg("The " + faction("player").units[unit.level].toLowerCase() + " cleared a stump. Its turn is spent.", "good");
      S.selUnit = null; S.sel = toKey; S.lastPlaced = toKey;
    } else if (to.occ.kind === "unit") {
      if (to.occ === unit) { S.selUnit = null; renderAll(); return; }
      if (unit.level + to.occ.level > 4) { logMsg("Combined strength would exceed 4; they cannot merge.", "bad"); renderAll(); return; }
      pushUndo();
      // Слияние тратит ход, только если хотя бы один из двух уже потратил свой:
      // атаковал врага, выполол сорняк или убрал пенёк. Если оба ещё не ходили
      // в этом смысле, слившийся юнит может ходить дальше в этот же ход.
      var mergedMoved = !!(unit.moved || to.occ.moved);
      to.occ.level += unit.level; to.occ.moved = mergedMoved; from.occ = null;
      logMsg("Merged: this is now a " + faction("player").units[to.occ.level].toLowerCase() +
        " (strength " + to.occ.level + ", wages " + WAGES[to.occ.level] + "). " +
        (mergedMoved ? "One of them had already spent its turn, so the merged unit has acted this turn." : "Neither had acted yet, so the merged unit can still move this turn."), "good");
      S.selUnit = mergedMoved ? null : toKey; S.sel = toKey; S.lastPlaced = toKey;
    } else {
      logMsg("The hex is occupied by a scarecrow; you can't move there.", "bad"); renderAll(); return;
    }
  } else if (to.owner !== "player" && attackTargets(fromKey).has(toKey)) {
    pushUndo();
    captureHex(fromKey, toKey);
    S.selUnit = null; S.sel = toKey; S.lastPlaced = toKey;
    checkEnd();
  } else if (to.owner !== "player") {
    logMsg("Can't attack there: the hex is not next to the gardener's territory, or its defense " +
      defense(toKey) + " is not below strength " + unit.level + ".", "bad");
  } else {
    logMsg("That hex belongs to another of your territories. Move the gardener within its own territory first, or capture the hex in between.", "bad");
  }
  renderAll();
}

function placeBought(k) {
  var terr = selectedTerr();
  var t = tile(k);
  var placedUnitKey = null;
  if (!t || t.outside || t.blocked) {
    logMsg(t && t.blocked === "water" ? "That is a puddle: nobody can be placed there." : t && t.blocked === "rock" ? "There is a boulder here: nobody can be placed there." : "Can't place there.", "bad");
    renderAll(); return;
  }
  if (!terr || terrOf(k) !== terr) { logMsg("You can only place on hexes of the selected territory.", "bad"); renderAll(); return; }
  if (S.buy === "unit") {
    if (terr.money < UNIT_COST) { logMsg("This territory's treasury does not have enough coins.", "bad"); renderAll(); return; }
    if (t.capital) { logMsg("The capital hex holds the lair: nobody stands on a capital, so a gardener cannot be placed there.", "bad"); renderAll(); return; }
    if (!t.occ) {
      pushUndo();
      terr.money -= UNIT_COST;
      t.occ = { kind: "unit", level: 1, moved: false };
      if (t.weed) { t.weed = null; t.occ.moved = true; logMsg("The gardener came out and cleared the weed on the hex at once. Clearing spent its turn.", "good"); }
      else { logMsg("The gardener is out and selected: your next tap on a hex is its move, this same turn.", "good"); placedUnitKey = k; }
      S.lastPlaced = k;
    } else if (t.occ.kind === "stump") {
      pushUndo();
      terr.money -= UNIT_COST;
      t.occ = { kind: "unit", level: 1, moved: true };
      logMsg("The gardener came out and cleared the stump on the hex. That spent its turn.", "good");
      S.lastPlaced = k;
    } else if (t.occ.kind === "unit") {
      if (t.occ.level + 1 > 4) { logMsg("This hex already has strength 4; it can't get stronger.", "bad"); renderAll(); return; }
      pushUndo();
      terr.money -= UNIT_COST;
      // Купленный юнит ещё не ходил, поэтому результат зависит от второго:
      // если тот тоже не ходил, слившийся может ходить в этот же ход.
      var mergedMoved = !!t.occ.moved;
      t.occ.level += 1; t.occ.moved = mergedMoved;
      logMsg("Merged on purchase: this is now a " + faction("player").units[t.occ.level].toLowerCase() + " (strength " + t.occ.level + "). " +
        (mergedMoved ? "That unit had already spent its turn, so the merged unit has acted this turn." : "Neither had acted yet, so the merged unit is selected and can move this turn."), "good");
      if (!mergedMoved) placedUnitKey = k;
      S.lastPlaced = k;
    } else { logMsg("The hex is occupied by a scarecrow.", "bad"); renderAll(); return; }
  } else if (S.buy === "scarecrow") {
    if (terr.money < SCARECROW_COST) { logMsg("This territory's treasury does not have enough coins.", "bad"); renderAll(); return; }
    if (t.occ) { logMsg("A scarecrow goes on an empty hex.", "bad"); renderAll(); return; }
    if (t.weed) { logMsg("There is a weed on this hex. Clear it first: place a gardener here.", "bad"); renderAll(); return; }
    if (t.capital) { logMsg("The house stands on this hex; a scarecrow won't fit here.", "bad"); renderAll(); return; }
    pushUndo();
    terr.money -= SCARECROW_COST;
    t.occ = { kind: "scarecrow" };
    logMsg("Scarecrow placed: defense 2 for this hex and its friendly neighbors.", "good");
    S.lastPlaced = k;
  }
  S.buy = null; S.sel = k;
  // Главное исправление: купленный юнит, который ещё может ходить,
  // сразу становится выбранным, иначе следующий щелчок уходил впустую.
  S.selUnit = placedUnitKey;
  renderAll();
}

function onTileClick(k) {
  if (S.busy || S.over) return;
  var t = tile(k);
  if (!t || t.outside) return;
  if (t.blocked) {
    if (S.buy) { placeBought(k); return; }
    if (S.selUnit) { doUnitAction(S.selUnit, k); return; }
    S.sel = k; S.selUnit = null;
    renderAll(); return;
  }
  if (S.buy) { placeBought(k); return; }
  if (S.selUnit) {
    if (k === S.selUnit) { S.selUnit = null; S.sel = k; renderAll(); return; }
    var u = tile(S.selUnit).occ;
    if (u && u.kind === "unit" && !u.moved) { doUnitAction(S.selUnit, k); return; }
    S.selUnit = null;
  }
  S.sel = k;
  if (t.owner === "player" && t.occ && t.occ.kind === "unit" && !t.occ.moved) S.selUnit = k;
  else S.selUnit = null;
  renderAll();
}

