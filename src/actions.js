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
    var what = victimOcc && victimOcc.kind === "unit" ? faction(victim).units[victimOcc.level].toLowerCase()
      : victimOcc && victimOcc.kind === "scarecrow" ? "пугало"
      : victimWasCapital ? "логово" : "клетку";
    logMsg("Ваш " + faction("player").units[unit.level].toLowerCase() + " захватил у " +
      faction(victim).plural.toLowerCase() + ": " + what + ".", "good");
    if (stolen > 0) logMsg("Вы взяли столицу врага и забрали всю её казну в казну вашей территории.", "good");
    if (terrsOf(owner).length < myTerrsBefore) logMsg("Ваши территории соединились, казна теперь общая, а столицей осталась столица атакующей территории.", "good");
    if (terrsOf(victim).length > victimTerrsBefore) logMsg("Территория вредителей разрезана на части, деньги поделены между частями.", "good");
    if (!tilesOf(victim).length) logMsg(faction(victim).plural + " полностью выгнаны из сада!", "good");
  } else if (victim === "player") {
    logMsg(faction(owner).plural + " захватили вашу клетку" +
      (victimOcc && victimOcc.kind === "unit" ? ": погиб " + faction("player").units[victimOcc.level].toLowerCase() : "") +
      (victimOcc && victimOcc.kind === "scarecrow" ? ": пугало разрушено" : "") + ".", "bad");
    if (stolen > 0) logMsg(faction(owner).plural + " взяли вашу столицу и забрали её казну: " + stolen + " монет.", "bad");
    if (terrsOf("player").length > victimTerrsBefore) logMsg("Вашу территорию разрезали на части. Отрезанная часть может обанкротиться.", "bad");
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
    logMsg(to && to.blocked === "water" ? "Это лужа: клетка непроходима, её нельзя занять или захватить." : to && to.blocked === "rock" ? "Здесь валун: клетка непроходима, её нельзя занять или захватить." : "Сюда нельзя.", "bad");
    renderAll(); return;
  }
  var terr = terrOf(fromKey);
  if (to.owner === "player" && terrOf(toKey) === terr) {
    // Внутри своей территории. На клетке столицы никто не стоит.
    if (to.capital) {
      logMsg("Это клетка логова: на столице никто не стоит, сюда ходить нельзя.", "bad");
      renderAll(); return;
    }
    if (!to.occ) {
      pushUndo();
      to.occ = unit; from.occ = null;
      if (to.weed) {
        to.weed = null; unit.moved = true;
        logMsg(faction("player").units[unit.level] + " выполол сорняк на своей клетке. Ход у него закончен.", "good");
        S.selUnit = null;
      } else {
        S.selUnit = toKey; // простое перемещение ход не тратит
      }
      S.sel = toKey; S.lastPlaced = toKey;
    } else if (to.occ.kind === "stump") {
      pushUndo();
      to.occ = unit; from.occ = null; unit.moved = true;
      logMsg(faction("player").units[unit.level] + " убрал пенёк. Ход у него закончен.", "good");
      S.selUnit = null; S.sel = toKey; S.lastPlaced = toKey;
    } else if (to.occ.kind === "unit") {
      if (to.occ === unit) { S.selUnit = null; renderAll(); return; }
      if (unit.level + to.occ.level > 4) { logMsg("Сумма сил больше 4, объединить нельзя.", "bad"); renderAll(); return; }
      pushUndo();
      // Слияние тратит ход, только если хотя бы один из двух уже потратил свой:
      // атаковал врага, выполол сорняк или убрал пенёк. Если оба ещё не ходили
      // в этом смысле, слившийся юнит может ходить дальше в этот же ход.
      var mergedMoved = !!(unit.moved || to.occ.moved);
      to.occ.level += unit.level; to.occ.moved = mergedMoved; from.occ = null;
      logMsg("Слияние: теперь здесь " + faction("player").units[to.occ.level].toLowerCase() +
        " (сила " + to.occ.level + ", жалованье " + WAGES[to.occ.level] + "). " +
        (mergedMoved ? "Один из них уже потратил ход, поэтому слившийся в этот ход уже ходил." : "Оба ещё не ходили, поэтому слившийся может ходить в этот же ход."), "good");
      S.selUnit = mergedMoved ? null : toKey; S.sel = toKey; S.lastPlaced = toKey;
    } else {
      logMsg("Клетка занята пугалом, сюда нельзя.", "bad"); renderAll(); return;
    }
  } else if (to.owner !== "player" && attackTargets(fromKey).has(toKey)) {
    pushUndo();
    captureHex(fromKey, toKey);
    S.selUnit = null; S.sel = toKey; S.lastPlaced = toKey;
    checkEnd();
  } else if (to.owner !== "player") {
    logMsg("Сюда атаковать нельзя: клетка не соседняя с территорией садовника или её защита " +
      defense(toKey) + " не меньше силы " + unit.level + ".", "bad");
  } else {
    logMsg("Это клетка другой вашей территории. Сначала переместите садовника по его территории или захватите клетку между ними.", "bad");
  }
  renderAll();
}

function placeBought(k) {
  var terr = selectedTerr();
  var t = tile(k);
  var placedUnitKey = null;
  if (!t || t.outside || t.blocked) {
    logMsg(t && t.blocked === "water" ? "Это лужа: сюда никого поставить нельзя." : t && t.blocked === "rock" ? "Здесь валун: сюда никого поставить нельзя." : "Сюда поставить нельзя.", "bad");
    renderAll(); return;
  }
  if (!terr || terrOf(k) !== terr) { logMsg("Ставить можно только на клетки выбранной территории.", "bad"); renderAll(); return; }
  if (S.buy === "unit") {
    if (terr.money < UNIT_COST) { logMsg("В казне этой территории не хватает монет.", "bad"); renderAll(); return; }
    if (t.capital) { logMsg("На клетке логово: на столице никто не стоит, садовника сюда не поставить.", "bad"); renderAll(); return; }
    if (!t.occ) {
      pushUndo();
      terr.money -= UNIT_COST;
      t.occ = { kind: "unit", level: 1, moved: false };
      if (t.weed) { t.weed = null; t.occ.moved = true; logMsg("Садовник вышел и сразу выполол сорняк на клетке. Очистка потратила его ход.", "good"); }
      else { logMsg("Садовник вышел на работу и сразу выбран: следующий ваш щелчок по клетке будет его ходом в этот же ход.", "good"); placedUnitKey = k; }
      S.lastPlaced = k;
    } else if (t.occ.kind === "stump") {
      pushUndo();
      terr.money -= UNIT_COST;
      t.occ = { kind: "unit", level: 1, moved: true };
      logMsg("Садовник вышел и убрал пенёк на клетке. Это потратило его ход.", "good");
      S.lastPlaced = k;
    } else if (t.occ.kind === "unit") {
      if (t.occ.level + 1 > 4) { logMsg("Здесь уже сила 4, сильнее некуда.", "bad"); renderAll(); return; }
      pushUndo();
      terr.money -= UNIT_COST;
      // Купленный юнит ещё не ходил, поэтому результат зависит от второго:
      // если тот тоже не ходил, слившийся может ходить в этот же ход.
      var mergedMoved = !!t.occ.moved;
      t.occ.level += 1; t.occ.moved = mergedMoved;
      logMsg("Слияние при покупке: теперь здесь " + faction("player").units[t.occ.level].toLowerCase() + " (сила " + t.occ.level + "). " +
        (mergedMoved ? "Тот юнит уже потратил ход, поэтому слившийся в этот ход уже ходил." : "Оба ещё не ходили, поэтому слившийся выбран и может ходить в этот же ход."), "good");
      if (!mergedMoved) placedUnitKey = k;
      S.lastPlaced = k;
    } else { logMsg("Клетка занята пугалом.", "bad"); renderAll(); return; }
  } else if (S.buy === "scarecrow") {
    if (terr.money < SCARECROW_COST) { logMsg("В казне этой территории не хватает монет.", "bad"); renderAll(); return; }
    if (t.occ) { logMsg("Пугало ставится на пустую клетку.", "bad"); renderAll(); return; }
    if (t.weed) { logMsg("На клетке сорняк. Сначала выполоть: поставьте сюда садовника.", "bad"); renderAll(); return; }
    if (t.capital) { logMsg("На клетке домик, пугало сюда не встанет.", "bad"); renderAll(); return; }
    pushUndo();
    terr.money -= SCARECROW_COST;
    t.occ = { kind: "scarecrow" };
    logMsg("Пугало поставлено: защита 2 у этой клетки и соседних своих.", "good");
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

