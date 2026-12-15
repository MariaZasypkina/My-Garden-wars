"use strict";
/* ================= Генерация карты ================= */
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

  // Форма поля: каждый раз новый неровный контур, а не прямоугольник.
  var totalCells = COLS * ROWS;
  var shape = randomBlob(Math.round(totalCells * 0.88));
  // Лужи: 2-3 скопления по 1-3 клетки. Валуны: 3-4 одиночные клетки.
  // Это непроходимые клетки: их нельзя захватить, занять или пройти сквозь них.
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
  // Игровые клетки должны остаться одним связным участком, иначе часть
  // сада окажется отрезана лужей и туда никто не сможет дойти.
  var playableSet = new Set();
  shape.forEach(function (k) { if (!blockedMap[k]) playableSet.add(k); });
  playableSet = largestComponent(playableSet);
  tiles.forEach(function (t, k) {
    if (playableSet.has(k)) { t.outside = false; t.blocked = null; }
    else if (blockedMap[k] && neighbors(k).some(function (n) { return playableSet.has(n); })) { t.outside = false; t.blocked = blockedMap[k]; }
    else { t.outside = true; t.blocked = null; }
  });

  // Весь сад поделён между пятью участниками: по три территории 5, 4 и 4 клетки.
  // Порядок рассеивания случаен: раньше еноты всегда расселялись четвёртыми,
  // когда свободного места уже меньше, и от этого могли вылетать первыми.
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
  // Оставшиеся ничейные игровые клетки раздать соседям, нейтральных клеток в Slay нет.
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
  // Изолированные остатки не достаются автоматически последней фракции.
  tiles.forEach(function (t) { if (!t.owner && !t.outside && !t.blocked) t.owner = FACTIONS[rnd(FACTIONS.length)].id; });

  computeTerrs();
  S.terrs.forEach(function (terr) {
    if (terr.orphan) return;
    // Казна зависит от размера именно этой территории: 5 монет за клетку.
    // У самой маленькой территории (2 клетки) выходит 10 монет, как раз на
    // одного садовника, у территории из 3 клеток 15, из 4 клеток 20 и т.д.
    terr.money = START_PER_CELL * terr.hexes.length;
  });
  // Юнитов в начале не выдают никому: садовники и вредители только покупаются.
  // Начальные сорняки: примерно 1/16 игровых клеток, как деревья в Slay.
  var all = Array.from(tiles.keys()).filter(function (k) { var t = tiles.get(k); return !t.outside && !t.blocked; });
  shuffle(all);
  var weedCount = Math.round(all.length / 16);
  for (var i = 0; i < all.length && weedCount > 0; i++) {
    var wt = tiles.get(all[i]);
    if (wt.occ || wt.weed || wt.capital) continue;
    wt.weed = isEdge(all[i]) && Math.random() < 0.5 ? "oduv" : "pyrei";
    weedCount--;
  }
  // Выбрать свою первую территорию для покупок.
  var mine = terrsOf("player").filter(function (t) { return !t.orphan; });
  if (mine.length) S.sel = mine[0].capital;

  // Случайный порядок ходов выбирается один раз, на всю игру: вредители,
  // которым выпало ходить раньше игрока, делают свой первый ход сразу, до игрока.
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

