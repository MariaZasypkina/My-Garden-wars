"use strict";
/* ================= Отрисовка ================= */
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

/* Оттенки территории: [внешняя граница, середина, глубь]. Цвет плавно
   темнеет к границе всей территории, а не к краям каждого гекса. */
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
/* Глубина клетки внутри её территории: 0 у внешней границы, дальше внутрь больше. */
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
  // На этом поле территории часто толщиной в две клетки, полностью внутренних
  // клеток почти нет, поэтому оттенок зависит ещё и от доли своих соседей:
  // чем больше соседей той же территории, тем светлее клетка.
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
/* Концы общей стороны двух соседних гексов. */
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
/* Путь общей стороны двух соседних гексов: для периметров и тонких подсказок. */
function sharedEdgePath(k, n, size) {
  var best = sharedEdgeEnds(k, n, size);
  return "M" + best[0][0].toFixed(1) + " " + best[0][1].toFixed(1) + " L" + best[1][0].toFixed(1) + " " + best[1][1].toFixed(1);
}
/* Та же сторона, но слегка волнистая: середина дугой уходит то наружу,
   то внутрь, поэтому край лужи плавный, а не из прямых отрезков. */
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
/* Волнистый замкнутый контур гекса: для клеток воды у самого края сетки. */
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
  var scheme = schemeName();
  var depth = terrDepth();
  var edges = "";
  // Газон под всем полем: прорехи формы и щели между гексами больше не тёмные.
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
      // Вода одним пятном: увеличенные гексы тем же цветом, что и заливка,
      // без внутренних границ. Сама вода светлая и полупрозрачная, а контур
      // по внешнему краю скопления слегка волнистый, не из прямых линий.
      // Волны не на каждой клетке, чтобы вода не перетягивала взгляд.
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
    // Цельная территория: гексы сидят плотно, обводка совпадает с заливкой,
    // а оттенок зависит от глубины клетки внутри территории.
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
    // Внутри территории только едва заметная подсказка клеток, по внешнему
    // краю выбранной территории золотой периметр вместо сетки по каждому гексу.
    neighbors(k).forEach(function (n) {
      var nt = tile(n);
      if (nt && !nt.outside && !nt.blocked && nt.terr === t.terr) {
        if (n > k) edges += '<path class="edge" stroke="rgba(255,255,255,0.20)" stroke-width="1" d="' + sharedEdgePath(k, n, HEX - 1.4) + '"/>';
      } else if (selTerrSet && selTerrSet.has(k) && t.owner === "player") {
        edges += '<path class="edge edge-perim" d="' + sharedEdgePath(k, n, HEX - 1.4) + '"/>';
      }
    });
    if (atkSet.has(k)) edges += '<path class="edge edge-atk" d="' + roundedHexPath(cx, cy, HEX - 1.4) + '"/>';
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

function ownerName(o) { return o === "player" ? "Ваша" : faction(o).plural; }
function occName(t) {
  var o = t.occ;
  if (!o) return "Пусто";
  if (o.kind === "unit") return faction(t.owner).units[o.level] + " (сила " + o.level + ", жалованье " + WAGES[o.level] + (o.moved ? ", уже ходил" : "") + ")";
  if (o.kind === "scarecrow") return "Пугало (защита 2)";
  if (o.kind === "stump") return "Пенёк (защита 1, к следующему ходу станет сорняком)";
  return "";
}

function renderInfo() {
  var box = document.getElementById("tileInfo");
  if (!S.sel || !tile(S.sel)) {
    box.innerHTML = '<span class="empty">Нажмите на клетку поля, чтобы посмотреть, что на ней. Казна видна только у ваших территорий.</span>';
    return;
  }
  var k = S.sel, t = tile(k);
  if (!t || t.outside) {
    box.innerHTML = '<span class="empty">Нажмите на клетку поля, чтобы посмотреть, что на ней. Казна видна только у ваших территорий.</span>';
    return;
  }
  if (t.blocked) {
    box.innerHTML = t.blocked === "water"
      ? '<div class="row"><span>Клетка</span><b>Лужа</b></div><div class="row"><span>Правило</span><b>непроходима: её нельзя захватить, занять или пройти сквозь неё</b></div>'
      : '<div class="row"><span>Клетка</span><b>Валун</b></div><div class="row"><span>Правило</span><b>непроходим: его нельзя захватить, занять или пройти сквозь него</b></div>';
    return;
  }
  var terr = terrOf(k);
  var rows = '<div class="row"><span>Чья клетка</span><b>' + ownerName(t.owner) + "</b></div>"
    + '<div class="row"><span>Что на ней</span><b>' + occName(t) + "</b></div>";
  if (t.weed) rows += '<div class="row"><span>Сорняк</span><b>' + WEED_NAMES[t.weed] + " (дохода нет)</b></div>";
  if (t.capital) rows += '<div class="row"><span>Логово</span><b>' + faction(t.owner).lair + " (защита 1)</b></div>";
  rows += '<div class="row"><span>Защита клетки</span><b>' + defense(k) + "</b></div>";
  if (terr.orphan) {
    rows += '<div class="row"><span>Территория</span><b>одиночная клетка, казны нет</b></div>';
  } else {
    rows += '<div class="row"><span>Территория</span><b>' + terr.hexes.length + " клеток</b></div>";
    if (terr.owner === "player") {
      var inc = terrIncome(terr), wag = terrWages(terr);
      rows += '<div class="row"><span>Казна территории</span><b>' + terr.money + " монет</b></div>"
        + '<div class="row"><span>Доход / жалованье</span><b>+' + inc + " / −" + wag + "</b></div>";
      if (terr.money + inc < wag)
        rows += '<div class="row"><span>Прогноз</span><b class="neg">банкротство в начале хода: погибнут все юниты</b></div>';
    } else {
      // Сколько денег у вредителей, игрок не знает: ни казны, ни дохода.
      rows += '<div class="row"><span>Казна территории</span><b>неизвестна</b></div>';
    }
  }
  box.innerHTML = rows;
}

function renderStats() {
  document.getElementById("stTurn").textContent = S.turn;
  var money = 0;
  terrsOf("player").forEach(function (t) { money += t.money; });
  document.getElementById("stCoins").textContent = money;
  document.getElementById("stMine").innerHTML = tilesOf("player").length + " <small>клеток</small>";
  var alive = 0, foeHexes = 0;
  FACTIONS.forEach(function (f) {
    if (f.id === "player") return;
    var n = tilesOf(f.id).length;
    if (n > 0) { alive++; foeHexes += n; }
  });
  document.getElementById("stFoes").innerHTML = alive + " <small>фракции, " + foeHexes + " клеток</small>";
}

function renderFactions() {
  document.getElementById("orderLine").textContent = "Порядок ходов на всю игру: " + orderText() + ".";
  // Диаграмма вместо таблицы: участники по убыванию числа клеток,
  // длина полосы пропорциональна числу клеток лидера. Денег вредителей
  // здесь нет и быть не должно: их казна игроку не видна.
  var rows = FACTIONS.map(function (f) {
    return {
      f: f,
      n: tilesOf(f.id).length,
      terrs: terrsOf(f.id).filter(function (t) { return !t.orphan; }).length
    };
  });
  rows.sort(function (a, b) { return b.n - a.n; });
  var max = 1;
  rows.forEach(function (r) { if (r.n > max) max = r.n; });
  document.getElementById("factionList").innerHTML = rows.map(function (r) {
    var pct = Math.round(r.n / max * 100);
    return '<div class="fbar' + (r.n === 0 ? " out" : "") + '"><span class="dot" style="background:var(--f-' + r.f.id + ')"></span>'
      + '<span class="fname">' + (r.f.id === "player" ? "Вы: садовники" : r.f.plural) + "</span>"
      + '<span class="ftrack"><span class="ffill" style="width:' + pct + '%;background:var(--f-' + r.f.id + ')"></span></span>'
      + '<span class="fnum">' + (r.n === 0 ? "выгнаны" : r.n) + "</span>"
      + (r.n > 0 ? '<span class="fterr">терр. ' + r.terrs + "</span>" : "")
      + "</div>";
  }).join("");
}

function renderShop() {
  var terr = selectedTerr();
  var canUnit = terr && !terr.orphan && terr.money >= UNIT_COST && !S.over;
  var canScare = terr && !terr.orphan && terr.money >= SCARECROW_COST && !S.over;
  var html = '<button class="item" data-buy="unit" ' + (canUnit ? "" : "disabled") + ">"
    + '<span class="nm"><svg width="26" height="26" viewBox="-16 -18 32 36">' + gardenerSVG(1) + '</svg>Садовник</span>'
    + '<span class="ds">Сила 1, жалованье 2/ход. Сильные получаются только слиянием.</span>'
    + '<span class="pr">10 монет</span></button>'
    + '<button class="item" data-buy="scarecrow" ' + (canScare ? "" : "disabled") + ">"
    + '<span class="nm"><svg width="26" height="26" viewBox="-16 -18 32 36">' + scarecrowSVG() + '</svg>Пугало</span>'
    + '<span class="ds">Защита 2 этой клетке и соседним своим. Жалованья нет, не двигается.</span>'
    + '<span class="pr">15 монет</span></button>';
  document.getElementById("shopBuy").innerHTML = html;
  document.querySelectorAll("[data-buy]").forEach(function (b) {
    if (S.buy === b.getAttribute("data-buy")) b.classList.add("active");
  });
  if (terr && terr.orphan) {
    // одиночная клетка не может покупать
  }
}

function renderLog() {
  var ul = document.getElementById("log");
  ul.innerHTML = S.log.slice(0, 9).map(function (m) {
    return '<li class="' + (m.cls || "") + '">' + m.text + "</li>";
  }).join("");
}
function logMsg(text, cls) { S.log.unshift({ text: text, cls: cls || "" }); }

function renderHint() {
  var h = document.getElementById("hintText");
  var txt;
  if (S.over) txt = "Игра окончена. Сгенерируйте новый сад, чтобы сыграть ещё.";
  else if (S.busy) txt = "Идёт ход вредителей. Порядок ходов: " + orderText() + ".";
  else if (S.buy === "unit") txt = "Выберите клетку выбранной территории для садовника. Можно на сорняк (сразу выполет), на пенька (уберёт) или на своего садовника (слияние).";
  else if (S.buy === "scarecrow") txt = "Выберите пустую клетку выбранной территории без сорняка для пугала.";
  else if (S.selUnit) txt = "Юнит выбран. Зелёная обводка: куда можно внутри территории, красная: кого можно атаковать. Простое перемещение по своей территории ход не тратит. Качающиеся и подсвеченные юниты ещё не ходили.";
  else {
    var terr = selectedTerr();
    if (terr && !terr.orphan && terr.money + terrIncome(terr) < terrWages(terr))
      txt = "Осторожно: выбранной территории не хватит на жалованье в начале следующего хода, и все её юниты погибнут. Срочно захватывайте клетки или не плодите дорогих юнитов.";
    else if (terr && !terr.orphan)
      txt = "Территория выбрана, в её казне " + terr.money + " монет. Выберите юнита на поле или купите садовника и пугало за деньги этой территории.";
    else txt = "Нажмите на свою клетку, чтобы выбрать территорию, или на своего садовника, чтобы ходить им.";
  }
  h.textContent = txt;
}

function renderAll() {
  renderBoard(); renderStats(); renderShop(); renderInfo(); renderLog(); renderHint(); renderFactions();
  document.getElementById("btnEndTurn").disabled = S.busy || S.over;
  document.getElementById("btnUndo").disabled = S.busy || S.over || !S.undoStack.length;
}

