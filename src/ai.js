"use strict";
/* ================= Pest turn (AI per game.rs) ================= */
function isForeignPlayable(n, fid) { var nt = tile(n); return !!nt && !nt.outside && !nt.blocked && nt.owner !== fid; }
function aiBestAttack(terr, diff) {
  var best = null;
  terr.hexes.forEach(function (h) {
    var t = tile(h);
    if (!t.occ || t.occ.kind !== "unit" || t.occ.moved) return;
    var targets = attackTargets(h);
    targets.forEach(function (tk) {
      var tt = tile(tk);
      var score = 3;
      if (tt.occ && tt.occ.kind === "unit") score = 4 + tt.occ.level;
      else if (tt.occ && tt.occ.kind === "scarecrow") score = 6;
      else if (tt.occ && tt.occ.kind === "stump") score = 3;
      if (tt.weed) score += 2;
      if (tt.capital) score += 3;
      // Bonus for cutting an enemy territory apart.
      if (diff.cut > 0) {
        var victim = tt.owner, rest = tilesOf(victim).filter(function (x) { return x !== tk; });
        var restSet = new Set(rest), seen = new Set(), parts = 0, minPart = 99;
        rest.forEach(function (rh) {
          if (seen.has(rh)) return;
          parts++; var sz = 0, stack = [rh]; seen.add(rh);
          while (stack.length) {
            var cur = stack.pop(); sz++;
            neighbors(cur).forEach(function (n) { if (restSet.has(n) && !seen.has(n)) { seen.add(n); stack.push(n); } });
          }
          if (sz < minPart) minPart = sz;
        });
        if (parts > 1) score += (minPart === 1 ? 12 : 6 * (parts - 1)) * diff.cut;
      }
      score *= diff.aggr * (0.9 + Math.random() * 0.2);
      if (!best || score > best.score) best = { from: h, to: tk, score: score };
    });
  });
  return best && best.score >= 2.4 ? best : null;
}

function aiTerrAction(terr, diff, repositioned) {
  if (diff.passChance && Math.random() < diff.passChance) return false;
  var fid = terr.owner;
  // 1) Best attack.
  var atk = aiBestAttack(terr, diff);
  if (atk) { captureHex(atk.from, atk.to); return true; }
  var income = terrIncome(terr), wages = terrWages(terr);
  // 2) Buy a strength 1 unit, only if the territory can survive the wages.
  if (!terr.orphan && terr.money >= UNIT_COST && terr.money - UNIT_COST + income >= wages + WAGES[1] + diff.reserve) {
    var weedHex = null, borderHex = null, anyHex = null;
    terr.hexes.forEach(function (h) {
      var t = tile(h);
      if (t.occ || t.capital) return;
      if (t.weed && !weedHex) weedHex = h;
      if (!anyHex) anyHex = h;
      if (!borderHex && neighbors(h).some(function (n) { return isForeignPlayable(n, fid); })) borderHex = h;
    });
    var spot = weedHex || borderHex || anyHex;
    if (spot) {
      terr.money -= UNIT_COST;
      var st = tile(spot);
      st.occ = { kind: "unit", level: 1, moved: false };
      if (st.weed) { st.weed = null; st.occ.moved = true; }
      return true;
    }
    // No free hex on its own land: the same direct strike the player has.
    // A bought unit goes straight onto an undefended enemy hex next to
    // the territory, so a full two-hex territory is not locked out of buying.
    var direct = buyAttackTargets(terr);
    if (direct.size) {
      var bestDirect = null, bestDirectScore = -1;
      direct.forEach(function (tk) {
        var tt = tile(tk);
        var sc = 3;
        if (tt.weed) sc += 2;
        if (tt.capital) sc += 3;
        sc *= 0.9 + Math.random() * 0.2;
        if (sc > bestDirectScore) { bestDirectScore = sc; bestDirect = tk; }
      });
      if (bestDirect) {
        terr.money -= UNIT_COST;
        buyCapture(terr, bestDirect);
        return true;
      }
    }
  }
  // 3) Merge, only if the next wages are covered by income.
  if (!terr.orphan) {
    var units = terr.hexes.filter(function (h) { var o = tile(h).occ; return o && o.kind === "unit"; });
    for (var i = 0; i < units.length; i++) {
      var src = tile(units[i]).occ;
      if (src.moved) continue;
      for (var j = 0; j < units.length; j++) {
        if (i === j) continue;
        var dst = tile(units[j]).occ;
        if (src.level + dst.level > 4) continue;
        var wagesAfter = wages - WAGES[src.level] - WAGES[dst.level] + WAGES[src.level + dst.level];
        if (wagesAfter > income) continue;
        // Merging makes sense if there is nearby defense the new rank can break through.
        var newRank = src.level + dst.level, useful = false;
        terr.hexes.forEach(function (h) {
          neighbors(h).forEach(function (n) { if (isForeignPlayable(n, fid) && defense(n) < newRank && defense(n) >= Math.max(src.level, dst.level)) useful = true; });
        });
        if (!useful && newRank < 4) continue;
        dst.level = newRank; dst.moved = !!(dst.moved || src.moved);
        tile(units[i]).occ = null;
        return true;
      }
    }
  }
  // 4) Scarecrow on a border hex, if there is money to spare.
  if (!terr.orphan && terr.money >= SCARECROW_COST + 15 && terr.hexes.length >= 4) {
    var hasScare = terr.hexes.some(function (h) { var o = tile(h).occ; return o && o.kind === "scarecrow"; });
    if (!hasScare) {
      var spot2 = null;
      terr.hexes.forEach(function (h) {
        var t = tile(h);
        if (spot2 || t.occ || t.weed || t.capital) return;
        if (neighbors(h).some(function (n) { return isForeignPlayable(n, fid); })) spot2 = h;
      });
      if (spot2) { terr.money -= SCARECROW_COST; tile(spot2).occ = { kind: "scarecrow" }; return true; }
    }
  }
  // 5) Clear weeds with own units.
  for (var a = 0; a < terr.hexes.length; a++) {
    var uh = terr.hexes[a], uo = tile(uh).occ;
    if (!uo || uo.kind !== "unit" || uo.moved) continue;
    var weedSpot = null;
    terr.hexes.forEach(function (h) { var t = tile(h); if (!weedSpot && t.weed && !t.occ) weedSpot = h; });
    if (weedSpot) {
      tile(weedSpot).occ = uo; tile(weedSpot).weed = null; uo.moved = true; tile(uh).occ = null;
      return true;
    }
    break;
  }
  // 6) Move units to the territory border.
  for (var b = 0; b < terr.hexes.length; b++) {
    var bh = terr.hexes[b], bo = tile(bh).occ;
    if (!bo || bo.kind !== "unit" || bo.moved || repositioned.has(bo)) continue;
    var onBorder = neighbors(bh).some(function (n) { return isForeignPlayable(n, fid); });
    if (onBorder) { repositioned.add(bo); continue; }
    var dest = null;
    terr.hexes.forEach(function (h) {
      var t = tile(h);
      if (dest || t.occ || t.weed || t.capital) return;
      if (neighbors(h).some(function (n) { return isForeignPlayable(n, fid); })) dest = h;
    });
    if (dest) {
      tile(dest).occ = bo; tile(bh).occ = null; repositioned.add(bo);
      return true;
    }
    repositioned.add(bo);
  }
  return false;
}

function aiPlay(fid) {
  var diff = DIFFS[S.diff];
  var repositioned = new Set();
  var guard = 0;
  while (guard++ < 60) {
    if (S.over) return;
    var acted = false;
    var terrs = terrsOf(fid);
    for (var i = 0; i < terrs.length; i++) {
      // Territories are recomputed after captures; find the current one by hex.
      var cur = terrOf(terrs[i].hexes[0]);
      if (!cur || cur.owner !== fid) continue;
      if (aiTerrAction(cur, diff, repositioned)) { acted = true; break; }
    }
    if (!acted) break;
  }
}
