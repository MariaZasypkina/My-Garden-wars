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
  var out = "";
  S.tiles.forEach(function (t, k) {
    if (t.outside) return;
    var ctr = center(k), cx = ctr[0], cy = ctr[1];
    var hexPath = roundedHexPath(cx, cy, HEX - 2.5);
    if (t.blocked) {
      var bcls = "hex blocked" + (S.sel === k ? " sel" : "");
      out += '<g class="' + bcls + '" data-key="' + k + '">'
        + '<path class="face f-' + (t.blocked === "water" ? "water" : "rock") + '" d="' + hexPath + '"/>'
        + '<g class="piece" transform="translate(' + cx + "," + cy + ')">' + (t.blocked === "water" ? waterSVG() : boulderSVG()) + "</g>"
        + "</g>";
      return;
    }
    var cls = "hex";
    if (selTerrSet && selTerrSet.has(k) && t.owner === "player") cls += " terr";
    if (atkSet.has(k)) cls += " atk";
    else if (moveSet.has(k)) {
      var mo = t.occ;
      if (!mo || mo.kind === "stump" || (mo.kind === "unit" && su && mo.level + su.occ.level <= 4)) cls += " reach";
    }
    if (S.sel === k) cls += " sel";
    if (t.occ && t.occ.kind === "unit" && t.occ.moved) cls += " dim";
    var ready = t.owner === "player" && t.occ && t.occ.kind === "unit" && !t.occ.moved && !S.busy && !S.over;
    var pieceInner = t.occ ? (ready ? '<g class="sway">' + pieceSVG(t.occ, t.owner) + "</g>" : pieceSVG(t.occ, t.owner)) : "";
    out += '<g class="' + cls + '" data-key="' + k + '">'
      + '<path class="face f-' + t.owner + '" d="' + hexPath + '"/>'
      + (t.capital && !t.occ ? '<g class="piece" transform="translate(' + cx + "," + cy + ')">' + lairSVG(t.owner) + "</g>" : "")
      + (t.capital && t.occ ? '<g class="piece" transform="translate(' + (cx - 19) + "," + (cy + 16) + ') scale(0.5)">' + lairSVG(t.owner) + "</g>" : "")
      + (t.weed ? '<g class="piece" transform="translate(' + (cx + 15) + "," + (cy - 14) + ') scale(0.72)">' + weedSVG(t.weed) + "</g>" : "")
      + (t.occ ? '<g class="piece' + (S.lastPlaced === k ? " pop" : "") + '" transform="translate(' + cx + "," + cy + ')">' + pieceInner + "</g>" : "")
      + "</g>";
  });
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
    box.innerHTML = '<span class="empty">Нажмите на клетку поля, чтобы посмотреть, что на ней и какая у её территории казна.</span>';
    return;
  }
  var k = S.sel, t = tile(k);
  if (!t || t.outside) {
    box.innerHTML = '<span class="empty">Нажмите на клетку поля, чтобы посмотреть, что на ней и какая у её территории казна.</span>';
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
    var inc = terrIncome(terr), wag = terrWages(terr);
    rows += '<div class="row"><span>Территория</span><b>' + terr.hexes.length + " клеток</b></div>"
      + '<div class="row"><span>Казна территории</span><b>' + terr.money + " монет</b></div>"
      + '<div class="row"><span>Доход / жалованье</span><b>+' + inc + " / −" + wag + "</b></div>";
    if (terr.owner === "player" && terr.money + inc < wag)
      rows += '<div class="row"><span>Прогноз</span><b class="neg">банкротство в начале хода: погибнут все юниты</b></div>';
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
  var ul = document.getElementById("factionList");
  ul.innerHTML = FACTIONS.map(function (f) {
    var n = tilesOf(f.id).length;
    var terrs = terrsOf(f.id).filter(function (t) { return !t.orphan; }).length;
    return '<li class="' + (n === 0 ? "out" : "") + '"><span class="dot" style="background:var(--f-' + f.id + ')"></span>' +
      '<span class="nm2">' + (f.id === "player" ? "Вы: садовники" : f.plural) + "</span>" +
      '<span class="cnt">' + (n === 0 ? "выгнаны" : n + " клеток, территорий: " + terrs) + "</span></li>";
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
  else if (S.busy) txt = "Ход вредителей: гусеницы, птицы, еноты и слизни думают…";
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

