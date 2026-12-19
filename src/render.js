"use strict";
/* ================= Rendering ================= */
function roundedHexPath(cx, cy, size) {
  var pts = [];
  for (var i = 0; i < 6; i++) {
    var a = Math.PI / 180 * (60 * i - 30);
    pts.push([cx + size * Math.cos(a), cy + size * Math.sin(a)]);
  }
  var r = size * 0.24, d = "";
  for (var j = 0; j < 6; j++) {
    var p = pts[j], prev = pts[(j + 5) % 6], next = pts[(j + 1) % 6];
    var v1x = prev[0] - p[0], v1y = prev[1] - p[1];
    var v2x = next[0] - p[0], v2y = next[1] - p[1];
    var l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
    var ax = p[0] + v1x / l1 * r, ay = p[1] + v1y / l1 * r;
    var bx = p[0] + v2x / l2 * r, by = p[1] + v2y / l2 * r;
    d += (j === 0 ? "M" : "L") + ax.toFixed(1) + " " + ay.toFixed(1) + " Q" + p[0].toFixed(1) + " " + p[1].toFixed(1) + " " + bx.toFixed(1) + " " + by.toFixed(1) + " ";
  }
  return d + "Z";
}
function center(k) {
  var cr = parseKey(k), c = cr[0], r = cr[1];
  return [HEX * Math.sqrt(3) * (c + 0.5 * (r % 2)) + HEX, HEX * 1.5 * r + HEX];
}

/* Territory shades: [outer edge, middle, depth]. The color smoothly
   darkens toward the border of the whole territory, not toward each hex's edges. */
var FACTION_SHADES = {
  player: { light: ["#8fb95e", "#a9cf7d", "#c4e29b"], dark: ["#4a702c", "#5d8a38", "#719f47"] },
  gus: { light: ["#dfae42", "#eec96e", "#f6dc96"], dark: ["#7d6424", "#9a7c2e", "#ad8f3c"] },
  bird: { light: ["#7e97c9", "#9fb4dd", "#c0cfe9"], dark: ["#4d6589", "#5f7ca6", "#718cb3"] },
  rak: { light: ["#b0946e", "#c9b294", "#dcc7a8"], dark: ["#5f5040", "#77644c", "#87755c"] },
  slug: { light: ["#b28fc4", "#cdb1d8", "#decbe8"], dark: ["#5a4468", "#6f5580", "#7f6394"] }
};
var WATER_SHADES = { light: ["#a9cfdd", "#7fb0c4"], dark: ["#5d8296", "#47687c"] };
function schemeName() {
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
function hexCorners(cx, cy, size) {
  var pts = [];
  for (var i = 0; i < 6; i++) {
    var a = Math.PI / 180 * (60 * i - 30);
    pts.push([cx + size * Math.cos(a), cy + size * Math.sin(a)]);
  }
  return pts;
}
/* Depth of a hex inside its territory: 0 at the outer border, greater further inside. */
function terrDepth() {
  var depth = new Map();
  S.tiles.forEach(function (t, k) {
    if (t.outside || t.blocked || !t.owner) return;
    var border = neighbors(k).length < 6;
    neighbors(k).forEach(function (n) {
      var nt = tile(n);
      if (!nt || nt.outside || nt.blocked || nt.terr !== t.terr) border = true;
    });
    if (border) depth.set(k, 0);
  });
  var changed = true, guard = 0;
  while (changed && guard++ < 10) {
    changed = false;
    S.tiles.forEach(function (t, k) {
      if (t.outside || t.blocked || !t.owner || depth.has(k)) return;
      var min = 99;
      neighbors(k).forEach(function (n) {
        var nt = tile(n);
        if (nt && nt.terr === t.terr && depth.has(n)) min = Math.min(min, depth.get(n));
      });
      if (min < 99) { depth.set(k, Math.min(min + 1, 2)); changed = true; }
    });
  }
  S.tiles.forEach(function (t, k) {
    if (!t.outside && !t.blocked && t.owner && !depth.has(k)) depth.set(k, 2);
  });
  // On this board territories are often two hexes thick, with almost no fully interior
  // hexes, so the shade also depends on the share of own neighbors:
  // the more neighbors from the same territory, the lighter the hex.
  var shade = new Map();
  S.tiles.forEach(function (t, k) {
    if (t.outside || t.blocked || !t.owner) return;
    var same = 0;
    neighbors(k).forEach(function (n) { var nt = tile(n); if (nt && nt.terr === t.terr) same++; });
    var byNeigh = same >= 4 ? 2 : same >= 2 ? 1 : 0;
    shade.set(k, Math.max(depth.get(k) || 0, byNeigh));
  });
  return shade;
}
/* Endpoints of the shared side of two neighboring hexes. */
function sharedEdgeEnds(k, n, size) {
  var a = center(k), b = center(n);
  var corners = hexCorners(a[0], a[1], size);
  var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  var best = null, bd = 1e18;
  for (var i = 0; i < 6; i++) {
    var p = corners[i], q = corners[(i + 1) % 6];
    var d = Math.hypot((p[0] + q[0]) / 2 - mx, (p[1] + q[1]) / 2 - my);
    if (d < bd) { bd = d; best = [p, q]; }
  }
  return best;
}
/* Path of the shared side of two neighboring hexes: for perimeters and thin hints. */
function sharedEdgePath(k, n, size) {
  var best = sharedEdgeEnds(k, n, size);
  return "M" + best[0][0].toFixed(1) + " " + best[0][1].toFixed(1) + " L" + best[1][0].toFixed(1) + " " + best[1][1].toFixed(1);
}
/* The same side, but slightly wavy: the middle arcs outward or
   inward, so a puddle edge is smooth rather than made of straight segments. */
function wavyEdgePath(k, n, size) {
  var ends = sharedEdgeEnds(k, n, size);
  var p = ends[0], q = ends[1];
  var a = center(k);
  var mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
  var nx = mx - a[0], ny = my - a[1];
  var nl = Math.hypot(nx, ny) || 1;
  var cr = parseKey(k), cn = parseKey(n);
  var sgn = ((cr[0] * 7 + cr[1] * 13 + cn[0] * 3 + cn[1] * 5) % 2 === 0) ? 1 : -1;
  var amp = 2.4 * sgn;
  var cxp = mx + nx / nl * amp, cyp = my + ny / nl * amp;
  return "M" + p[0].toFixed(1) + " " + p[1].toFixed(1) + " Q" + cxp.toFixed(1) + " " + cyp.toFixed(1) + " " + q[0].toFixed(1) + " " + q[1].toFixed(1);
}
/* Wavy closed hex outline: for water hexes at the very edge of the grid. */
function wavyHexPath(cx, cy, size, seed) {
  var corners = hexCorners(cx, cy, size);
  var d = "";
  for (var i = 0; i < 6; i++) {
    var p = corners[i], q = corners[(i + 1) % 6];
    var mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    var nx = mx - cx, ny = my - cy;
    var nl = Math.hypot(nx, ny) || 1;
    var amp = ((seed + i) % 2 === 0 ? 1 : -1) * 2.2;
    var cxp = mx + nx / nl * amp, cyp = my + ny / nl * amp;
    d += (i === 0 ? "M" + p[0].toFixed(1) + " " + p[1].toFixed(1) : "") + " Q" + cxp.toFixed(1) + " " + cyp.toFixed(1) + " " + q[0].toFixed(1) + " " + q[1].toFixed(1);
  }
  return d + " Z";
}

function renderBoard() {
  var svg = document.getElementById("board");
  var w = HEX * Math.sqrt(3) * (COLS + 0.5) + HEX * 0.6;
  var h = HEX * 1.5 * (ROWS - 1) + HEX * 2 + 4;
  svg.setAttribute("viewBox", "0 0 " + w.toFixed(0) + " " + h.toFixed(0));
  var selTerrSet = null;
  if (S.sel) { var st = terrOf(S.sel); if (st) selTerrSet = st.set; }
  var moveSet = new Set(), atkSet = new Set();
  if (S.selUnit) {
    var su = tile(S.selUnit);
    if (su && su.occ && su.occ.kind === "unit" && !su.occ.moved) {
      var ut = terrOf(S.selUnit);
      ut.hexes.forEach(function (h) { if (h !== S.selUnit) moveSet.add(h); });
      atkSet = attackTargets(S.selUnit);
    }
  }
  var buyAtkSet = new Set();
  if (S.buy === "unit") {
    var bTerr = selectedTerr();
    if (bTerr) buyAtkSet = buyAttackTargets(bTerr);
  }
  var scheme = schemeName();
  var depth = terrDepth();
  var edges = "";
  // Lawn under the whole board: gaps in the shape and between hexes are no longer dark.
  var out = '<rect x="0" y="0" width="' + w.toFixed(0) + '" height="' + h.toFixed(0) + '" fill="' + (scheme === "dark" ? "#26331a" : "#dde7c4") + '"/>';
  S.tiles.forEach(function (t, k) {
    if (!t.outside) return;
    var cr0 = parseKey(k), hash = (cr0[0] * 37 + cr0[1] * 91) % 10;
    var ctr0 = center(k);
    if (hash < 3) out += '<g class="lawn-decor" transform="translate(' + ctr0[0] + "," + ctr0[1] + ')" opacity="0.55"><path d="M-5 5 Q-4 -3 -7 -7 M0 5 Q0 -4 0 -9 M5 5 Q4 -3 7 -7" stroke="' + (scheme === "dark" ? "#42582c" : "#9db877") + '" stroke-width="1.7" fill="none" stroke-linecap="round"/></g>';
    else if (hash === 7) out += '<g class="lawn-decor" transform="translate(' + ctr0[0] + "," + ctr0[1] + ')"><circle r="2.4" fill="' + (scheme === "dark" ? "#7d94c0" : "#ffffff") + '" opacity="0.8"/><circle r="0.9" fill="#e5b34a"/></g>';
  });
  S.tiles.forEach(function (t, k) {
    if (t.outside) return;
    var ctr = center(k), cx = ctr[0], cy = ctr[1];
    var hexPath = roundedHexPath(cx, cy, HEX - 2.5);
    if (t.blocked === "water") {
      // Water as one patch: enlarged hexes in the same color as the fill,
      // with no inner borders. The water itself is light and translucent, and the outline
      // along the cluster's outer edge is slightly wavy, not made of straight lines.
      // Waves are not on every hex, so the water does not draw too much attention.
      var wsh = WATER_SHADES[scheme];
      var crw = parseKey(k);
      out += '<g class="hex blocked" data-key="' + k + '">'
        + '<path class="face" fill="' + wsh[0] + '" fill-opacity="0.85" stroke="' + wsh[0] + '" stroke-opacity="0.85" stroke-width="2" d="' + roundedHexPath(cx, cy, HEX - 0.6) + '"/>'
        + ((crw[0] + crw[1]) % 2 === 0 ? '<g class="piece" transform="translate(' + cx + "," + cy + ')">' + waterSVG() + "</g>" : "")
        + "</g>";
      neighbors(k).forEach(function (n) {
        var nt = tile(n);
        if (!nt || nt.blocked !== "water") edges += '<path class="edge edge-water" d="' + wavyEdgePath(k, n, HEX - 1.2) + '"/>';
      });
      if (neighbors(k).length < 6) edges += '<path class="edge edge-water" d="' + wavyHexPath(cx, cy, HEX - 1.2, crw[0] * 3 + crw[1]) + '"/>';
      if (S.sel === k) edges += '<path class="edge edge-sel" d="' + roundedHexPath(cx, cy, HEX - 1.2) + '"/>';
      return;
    }
    if (t.blocked) {
      out += '<g class="hex blocked" data-key="' + k + '">'
        + '<path class="face f-rock" stroke="#8a8072" stroke-width="1.4" d="' + hexPath + '"/>'
        + '<g class="piece" transform="translate(' + cx + "," + cy + ')">' + boulderSVG() + "</g>"
        + "</g>";
      if (S.sel === k) edges += '<path class="edge edge-sel" d="' + hexPath + '"/>';
      return;
    }
    // Solid territory: hexes sit tightly, the stroke matches the fill,
    // and the shade depends on the hex's depth inside the territory.
    var shades = FACTION_SHADES[t.owner][scheme];
    var fill = shades[Math.min(depth.get(k) || 0, 2)];
    var cls = "hex";
    if (t.occ && t.occ.kind === "unit" && t.occ.moved) cls += " dim";
    var ready = t.owner === "player" && t.occ && t.occ.kind === "unit" && !t.occ.moved && !S.busy && !S.over;
    var pieceInner = t.occ ? (ready ? '<g class="sway">' + pieceSVG(t.occ, t.owner) + "</g>" : pieceSVG(t.occ, t.owner)) : "";
    out += '<g class="' + cls + '" data-key="' + k + '">'
      + '<path class="face" fill="' + fill + '" stroke="' + fill + '" stroke-width="1.6" d="' + roundedHexPath(cx, cy, HEX - 1.4) + '"/>'
      + (t.capital && !t.occ ? '<g class="piece" transform="translate(' + cx + "," + cy + ')">' + lairSVG(t.owner) + "</g>" : "")
      + (t.capital && t.occ ? '<g class="piece" transform="translate(' + (cx - 19) + "," + (cy + 16) + ') scale(0.5)">' + lairSVG(t.owner) + "</g>" : "")
      + (t.weed ? '<g class="piece" transform="translate(' + (cx + 15) + "," + (cy - 14) + ') scale(0.72)">' + weedSVG(t.weed) + "</g>" : "")
      + (t.occ ? '<g class="piece' + (S.lastPlaced === k ? " pop" : "") + '" transform="translate(' + cx + "," + cy + ')">' + pieceInner + "</g>" : "")
      + "</g>";
    // Inside a territory only a barely visible hex hint; along the outer
    // edge of the selected territory a gold perimeter instead of a grid on every hex.
    neighbors(k).forEach(function (n) {
      var nt = tile(n);
      if (nt && !nt.outside && !nt.blocked && nt.terr === t.terr) {
        if (n > k) edges += '<path class="edge" stroke="rgba(255,255,255,0.20)" stroke-width="1" d="' + sharedEdgePath(k, n, HEX - 1.4) + '"/>';
      } else if (selTerrSet && selTerrSet.has(k) && t.owner === "player") {
        edges += '<path class="edge edge-perim" d="' + sharedEdgePath(k, n, HEX - 1.4) + '"/>';
      }
    });
    if (atkSet.has(k) || buyAtkSet.has(k)) edges += '<path class="edge edge-atk" d="' + roundedHexPath(cx, cy, HEX - 1.4) + '"/>';
    else if (moveSet.has(k)) {
      var mo = t.occ;
      if (!mo || mo.kind === "stump" || (mo.kind === "unit" && su && mo.level + su.occ.level <= 4))
        edges += '<path class="edge edge-reach" d="' + roundedHexPath(cx, cy, HEX - 1.4) + '"/>';
    }
    if (S.sel === k) edges += '<path class="edge edge-sel" d="' + roundedHexPath(cx, cy, HEX - 1.4) + '"/>';
  });
  out += edges;
  svg.innerHTML = out;
  S.lastPlaced = null;
}

function ownerName(o) { return o === "player" ? "Yours" : faction(o).plural; }
function occName(t) {
  var o = t.occ;
  if (!o) return "Empty";
  if (o.kind === "unit") return faction(t.owner).units[o.level] + " (strength " + o.level + ", wages " + WAGES[o.level] + (o.moved ? ", already moved" : "") + ")";
  if (o.kind === "scarecrow") return "Scarecrow (defense 2)";
  if (o.kind === "stump") return "Stump (defense 1; becomes a weed next turn)";
  return "";
}

function renderInfo() {
  var box = document.getElementById("tileInfo");
  if (!S.sel || !tile(S.sel)) {
    box.innerHTML = '<span class="empty">Tap a hex on the board to see what is on it. Only the gold of your own territories is visible.</span>';
    return;
  }
  var k = S.sel, t = tile(k);
  if (!t || t.outside) {
    box.innerHTML = '<span class="empty">Tap a hex on the board to see what is on it. Only the gold of your own territories is visible.</span>';
    return;
  }
  if (t.blocked) {
    box.innerHTML = t.blocked === "water"
      ? '<div class="row"><span>Tile</span><b>Puddle</b></div><div class="row"><span>Rule</span><b>impassable: it cannot be captured, occupied or passed through</b></div>'
      : '<div class="row"><span>Tile</span><b>Boulder</b></div><div class="row"><span>Rule</span><b>impassable: it cannot be captured, occupied or passed through</b></div>';
    return;
  }
  var terr = terrOf(k);
  var rows = '<div class="row"><span>Owner</span><b>' + ownerName(t.owner) + "</b></div>"
    + '<div class="row"><span>On it</span><b>' + occName(t) + "</b></div>";
  if (t.weed) rows += '<div class="row"><span>Weed</span><b>' + WEED_NAMES[t.weed] + " (no income)</b></div>";
  if (t.capital) rows += '<div class="row"><span>Lair</span><b>' + faction(t.owner).lair + " (defense 1)</b></div>";
  rows += '<div class="row"><span>Hex defense</span><b>' + defense(k) + "</b></div>";
  if (terr.orphan) {
    rows += '<div class="row"><span>Territory</span><b>single hex, no treasury</b></div>';
  } else {
    rows += '<div class="row"><span>Territory</span><b>' + terr.hexes.length + " hexes</b></div>";
    if (terr.owner === "player") {
      var inc = terrIncome(terr), wag = terrWages(terr);
      rows += '<div class="row"><span>Territory gold</span><b>' + terr.money + " coins</b></div>"
        + '<div class="row"><span>Income / wages</span><b>+' + inc + " / −" + wag + "</b></div>";
      if (terr.money + inc < wag)
        rows += '<div class="row"><span>Forecast</span><b class="neg">bankruptcy at the start of the turn: all units die</b></div>';
    } else {
      // The player does not know how much money the pests have: neither treasury nor income.
      rows += '<div class="row"><span>Territory gold</span><b>unknown</b></div>';
    }
  }
  box.innerHTML = rows;
}

function renderStats() {
  document.getElementById("stTurn").textContent = S.turn;
  // At the top, the gold of the current (selected) territory only, not the total across all:
  // each territory has its own treasury, and only it is spent.
  var goldEl = document.getElementById("stGold");
  var subEl = document.getElementById("stGoldSub");
  var terr = selectedTerr();
  var atRisk = !!(terr && !terr.orphan && terr.money + terrIncome(terr) < terrWages(terr));
  document.getElementById("stWarn").hidden = !atRisk;
  document.getElementById("tbGold").classList.toggle("warn", atRisk);
  if (terr && !terr.orphan) {
    goldEl.textContent = terr.money;
    subEl.textContent = "+" + terrIncome(terr) + " / −" + terrWages(terr) + " per turn";
  } else if (terr) {
    goldEl.textContent = "–";
    subEl.textContent = "single hex: no treasury";
  } else {
    goldEl.textContent = "–";
    var t = S.sel ? tile(S.sel) : null;
    subEl.textContent = t && t.owner && t.owner !== "player" ? "enemy gold is hidden" : "tap your territory";
  }
}

function renderFactions() {
  document.getElementById("orderLine").textContent = "Turn order for the whole game: " + orderText() + ".";
  // Participants as one shared bar in turn order: a segment's width is the share
  // of the side's hexes out of all occupied hexes; the ratio is visible by volume,
  // with no numbers. Pest money is not shown here: their treasury is hidden from the player.
  var order = S.order || FACTIONS.map(function (f) { return f.id; });
  var total = 0;
  FACTIONS.forEach(function (f) { total += tilesOf(f.id).length; });
  if (!total) total = 1;
  document.getElementById("pbar").innerHTML = order.map(function (id) {
    var n = tilesOf(id).length;
    if (!n) return "";
    return '<span class="pseg" style="width:' + (n / total * 100).toFixed(2) + '%;background:var(--f-' + id + ')"></span>';
  }).join("");
  document.getElementById("plegend").innerHTML = order.map(function (id) {
    var n = tilesOf(id).length;
    return '<span class="pitem' + (n === 0 ? " out" : "") + '"><span class="dot" style="background:var(--f-' + id + ')"></span>'
      + (id === "player" ? "You" : faction(id).plural) + "</span>";
  }).join("");
}

function renderShop() {
  var terr = selectedTerr();
  var canUnit = terr && !terr.orphan && terr.money >= UNIT_COST && !S.over;
  var canScare = terr && !terr.orphan && terr.money >= SCARECROW_COST && !S.over;
  var html = '<button class="item" data-buy="unit" aria-label="Buy a gardener for 10 coins" title="Strength 1, wages 2 per turn. Can go straight onto an undefended enemy hex next to its territory. Stronger ones come only from merging." ' + (canUnit ? "" : "disabled") + ">"
    + '<span class="nm"><svg width="22" height="22" viewBox="-13 -16 26 26" aria-hidden="true">' + gardenerSVG(1) + '</svg>Gardener</span>'
    + '<span class="pr">10</span></button>'
    + '<button class="item" data-buy="scarecrow" aria-label="Buy a scarecrow for 15 coins" title="Defense 2 for its hex and friendly neighbors. No wages, never moves." ' + (canScare ? "" : "disabled") + ">"
    + '<span class="nm"><svg width="22" height="22" viewBox="-16 -18 32 36" aria-hidden="true">' + scarecrowSVG() + '</svg>Scarecrow</span>'
    + '<span class="pr">15</span></button>';
  document.getElementById("shopBuy").innerHTML = html;
  document.querySelectorAll("[data-buy]").forEach(function (b) {
    if (S.buy === b.getAttribute("data-buy")) b.classList.add("active");
  });
  if (terr && terr.orphan) {
    // a single hex cannot buy
  }
}

function renderLog() {
  var ul = document.getElementById("log");
  ul.innerHTML = S.log.slice(0, 9).map(function (m) {
    return '<li class="' + (m.cls || "") + '">' + m.text + "</li>";
  }).join("");
}
function logMsg(text, cls) { S.log.unshift({ text: text, cls: cls || "" }); }

/* The tip text lives only in the "?" panel, purchase hints included.
   Nothing pops up over the board; the bankruptcy warning is the red
   mark and red figures in the top bar (see renderStats). */
function renderHint() {
  var h = document.getElementById("hintText");
  var txt;
  if (S.over) txt = "The game is over. Start a new garden to play again.";
  else if (S.busy) txt = "The pests are moving. Turn order: " + orderText() + ".";
  else if (S.buy === "unit")
    txt = "Tap a hex of this territory for the gardener (a weed or stump is cleared, your own gardener merges), or a red-outlined enemy hex to capture it at once.";
  else if (S.buy === "scarecrow")
    txt = "Pick an empty hex of the selected territory, with no weed, for the scarecrow.";
  else if (S.selUnit) txt = "Green outline: moves inside its territory, free. Red: attacks. Swaying, glowing units have not moved yet.";
  else {
    var terr = selectedTerr();
    if (terr && !terr.orphan && terr.money + terrIncome(terr) < terrWages(terr))
      txt = "Careful: this territory cannot cover wages next turn, and all its units will die. Capture more hexes.";
    else if (terr && !terr.orphan)
      txt = "Territory selected, " + terr.money + " coins. Tap a unit, or buy a gardener or scarecrow.";
    else txt = "Tap one of your hexes to select a territory, or tap your gardener to move it.";
  }
  h.textContent = txt;
}

function renderAll() {
  renderBoard(); renderStats(); renderShop(); renderInfo(); renderLog(); renderHint(); renderFactions();
  document.getElementById("btnEndTurn").disabled = S.busy || S.over;
  document.getElementById("btnUndo").disabled = S.busy || S.over || !S.undoStack.length;
  maybeOfferDominance();
}
