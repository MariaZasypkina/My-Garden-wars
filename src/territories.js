"use strict";
/* ================= Территории =================
   Территория: связный набор клеток одного хозяина.
   У территории из 2+ клеток есть логово (столица) и своя казна.
   Одиночная клетка территорией не является: логова и казны нет. */
function computeTerrs() {
  var old = S.terrs || [];
  var capitalPref = S.capitalPreference || null;
  S.capitalPreference = null;
  var seen = new Set(), comps = [];
  S.tiles.forEach(function (t, k) {
    if (seen.has(k)) return;
    seen.add(k);
    if (!isPlayable(k) || !t.owner) return;
    var owner = t.owner, hexes = [], stack = [k];
    while (stack.length) {
      var cur = stack.pop(); hexes.push(cur);
      neighbors(cur).forEach(function (n) {
        var nt = tile(n);
        if (nt && isPlayable(n) && nt.owner === owner && !seen.has(n)) { seen.add(n); stack.push(n); }
      });
    }
    comps.push({ owner: owner, hexes: hexes, set: new Set(hexes), money: 0, capital: null, orphan: hexes.length < 2 });
  });
  // Деньги: каждая старая территория раздаёт свою казну новым территориям
  // того же хозяина пропорционально числу общих клеток (слияние = сумма,
  // разрезание = пропорциональное деление). Доля одиночных клеток теряется.
  old.forEach(function (ot) {
    if (!ot.money || ot.orphan) return;
    var targets = [];
    comps.forEach(function (c) {
      if (c.owner !== ot.owner) return;
      var ov = 0;
      ot.hexes.forEach(function (h) { if (c.set.has(h)) ov++; });
      if (ov > 0) targets.push({ c: c, ov: ov, share: 0 });
    });
    if (!targets.length) return;
    var totalOv = 0; targets.forEach(function (t) { totalOv += t.ov; });
    var assigned = 0;
    targets.forEach(function (t) { t.share = Math.floor(ot.money * t.ov / totalOv); assigned += t.share; });
    var rem = ot.money - assigned;
    targets.sort(function (a, b) { return (b.ov / totalOv) - (a.ov / totalOv); });
    for (var i = 0; rem > 0 && targets.length; i = (i + 1) % targets.length) { targets[i].share++; rem--; }
    targets.forEach(function (t) { t.c.money += t.share; });
  });
  comps.forEach(function (c) { if (c.orphan) c.money = 0; });
  // Логова: сохранить старое, если оно внутри и свободно от пугала,
  // иначе самый "внутренний" гекс территории.
  comps.forEach(function (c) {
    S.tiles.forEach(function (t) { /* сброс ниже по факту назначения */ });
    if (c.orphan) return;
    // При объединении территорий захватом столицей остаётся столица той
    // территории, откуда пришёл юнит, соединивший территории.
    if (capitalPref && capitalPref.owner === c.owner && c.set.has(capitalPref.capital)) {
      var prefTile = tile(capitalPref.capital);
      if (prefTile && !(prefTile.occ && prefTile.occ.kind === "scarecrow")) { c.capital = capitalPref.capital; return; }
    }
    var bestOld = null, bestOv = 0;
    old.forEach(function (ot) {
      if (ot.owner !== c.owner || !ot.capital || !c.set.has(ot.capital)) return;
      var ov = 0; ot.hexes.forEach(function (h) { if (c.set.has(h)) ov++; });
      if (ov > bestOv) { bestOv = ov; bestOld = ot; }
    });
    if (bestOld && !(tile(bestOld.capital).occ && tile(bestOld.capital).occ.kind === "scarecrow")) {
      c.capital = bestOld.capital; return;
    }
    var cx = 0, cy = 0;
    c.hexes.forEach(function (h) { var p = parseKey(h); cx += p[0]; cy += p[1]; });
    cx /= c.hexes.length; cy /= c.hexes.length;
    var best = null, bestScore = -1e9;
    c.hexes.forEach(function (h) {
      var t = tile(h);
      if (t.occ && t.occ.kind === "scarecrow") return;
      var inside = 0;
      neighbors(h).forEach(function (n) { if (c.set.has(n)) inside++; });
      var p = parseKey(h);
      var score = inside * 100 - Math.hypot(p[0] - cx, p[1] - cy);
      if (score > bestScore) { bestScore = score; best = h; }
    });
    c.capital = best || c.hexes[0];
  });
  S.tiles.forEach(function (t) { t.capital = false; t.terr = -1; });
  comps.forEach(function (c, i) {
    c.id = i;
    c.hexes.forEach(function (h) { tile(h).terr = i; });
    if (c.capital) tile(c.capital).capital = true;
  });
  S.terrs = comps;
}
function terrOf(k) { var t = tile(k); return t ? S.terrs[t.terr] : null; }
function terrsOf(owner) { return S.terrs.filter(function (t) { return t.owner === owner; }); }
function tilesOf(owner) {
  var out = [];
  S.tiles.forEach(function (t, k) { if (t.owner === owner) out.push(k); });
  return out;
}
function terrIncome(terr) {
  var n = 0;
  terr.hexes.forEach(function (h) { if (!tile(h).weed) n++; });
  return n;
}
function terrWages(terr) {
  var n = 0;
  terr.hexes.forEach(function (h) { var o = tile(h).occ; if (o && o.kind === "unit") n += WAGES[o.level]; });
  return n;
}

/* Защита клетки: максимум из силы юнита, пугала (2), логова (1), пенька (1)
   на самой клетке и на соседних клетках того же хозяина. */
function defense(k) {
  var t = tile(k); if (!t || t.outside || t.blocked) return 0;
  var best = 0;
  function consider(h) {
    var ht = tile(h);
    var o = ht.occ;
    if (o) {
      if (o.kind === "unit") best = Math.max(best, o.level);
      else if (o.kind === "scarecrow") best = Math.max(best, 2);
      else if (o.kind === "stump") best = Math.max(best, 1);
    }
    if (ht.capital) best = Math.max(best, 1);
  }
  consider(k);
  neighbors(k).forEach(function (n) { if (tile(n).owner === t.owner) consider(n); });
  return best;
}

