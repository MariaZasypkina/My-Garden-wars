"use strict";
/* ================= Сохранение партии (только PWA-версия) =================
   Этот файл есть только в репозитории, в Muse Space его нет: статическая
   страница не может хранить состояние, а установленное веб-приложение
   может. Партия пишется в localStorage после каждого изменения и
   восстанавливается при загрузке, поэтому закрытие и повторное открытие
   приложения не сбрасывает игру. Все обращения к хранилищу в try/catch:
   недоступное хранилище никогда не должно ломать игру. */
(function () {
  var KEY = "garden-wars-save-v1";
  var FACTION_IDS = FACTIONS.map(function (f) { return f.id; });

  function serialize() {
    var tiles = [];
    S.tiles.forEach(function (t, k) {
      tiles.push([k, t.owner, t.occ ? JSON.parse(JSON.stringify(t.occ)) : null,
                  t.weed, t.capital ? 1 : 0, t.outside ? 1 : 0, t.blocked]);
    });
    return {
      v: 1,
      diff: S.diff,
      turn: S.turn,
      order: S.order ? S.order.slice() : null,
      sel: S.sel,
      selUnit: S.selUnit,
      buy: S.buy,
      lastPlaced: S.lastPlaced,
      log: S.log.slice(0, 60),
      tiles: tiles,
      terrs: S.terrs.map(function (t) {
        return [t.owner, t.hexes.slice(), t.money, t.capital];
      }),
      undoStack: S.undoStack.slice(-40)
    };
  }

  function saveNow() {
    try {
      if (!S || S.busy) return; // во время хода вредителей не сохраняем
      if (S.over) { localStorage.removeItem(KEY); return; }
      localStorage.setItem(KEY, JSON.stringify(serialize()));
    } catch (e) { /* хранилище недоступно: игра продолжается без сохранения */ }
  }

  function validOcc(o) {
    if (o === null) return true;
    if (!o || typeof o !== "object") return false;
    if (o.kind === "scarecrow" || o.kind === "stump") return true;
    return o.kind === "unit" && o.level >= 1 && o.level <= 4;
  }

  function restore(data) {
    if (!data || data.v !== 1) return false;
    if (!DIFFS[data.diff]) return false;
    if (!(data.turn >= 1) || Math.floor(data.turn) !== data.turn) return false;
    if (!Array.isArray(data.order) || data.order.length !== FACTION_IDS.length) return false;
    var seenOrder = {};
    for (var i = 0; i < data.order.length; i++) {
      if (FACTION_IDS.indexOf(data.order[i]) < 0 || seenOrder[data.order[i]]) return false;
      seenOrder[data.order[i]] = true;
    }
    if (!Array.isArray(data.tiles) || data.tiles.length !== COLS * ROWS) return false;
    if (!Array.isArray(data.terrs) || !Array.isArray(data.log)) return false;

    var tiles = new Map();
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++)
      tiles.set(key(c, r), { owner: null, occ: null, weed: null, capital: false, terr: -1, outside: true, blocked: null });
    for (var j = 0; j < data.tiles.length; j++) {
      var row = data.tiles[j];
      if (!Array.isArray(row) || row.length !== 7) return false;
      var t = tiles.get(row[0]);
      if (!t) return false;
      if (row[1] !== null && FACTION_IDS.indexOf(row[1]) < 0) return false;
      if (!validOcc(row[2])) return false;
      if (row[3] !== null && row[3] !== "pyrei" && row[3] !== "oduv") return false;
      if (row[6] !== null && row[6] !== "water" && row[6] !== "rock") return false;
      t.owner = row[1];
      t.occ = row[2] ? JSON.parse(JSON.stringify(row[2])) : null;
      t.weed = row[3];
      t.capital = !!row[4];
      t.outside = !!row[5];
      t.blocked = row[6];
    }
    // Игрок и хотя бы один вредитель должны быть на поле, иначе партия
    // уже закончена или сохранение битое.
    var counts = {};
    tiles.forEach(function (t) { if (t.owner) counts[t.owner] = (counts[t.owner] || 0) + 1; });
    if (!counts.player) return false;
    var foes = 0;
    FACTION_IDS.forEach(function (id) { if (id !== "player") foes += counts[id] || 0; });
    if (!foes) return false;

    var oldTerrs = [];
    for (var m = 0; m < data.terrs.length; m++) {
      var tr = data.terrs[m];
      if (!Array.isArray(tr) || tr.length !== 4) return false;
      if (FACTION_IDS.indexOf(tr[0]) < 0 || !Array.isArray(tr[1]) || !(tr[2] >= 0)) return false;
      oldTerrs.push({
        owner: tr[0], hexes: tr[1].slice(), set: new Set(tr[1]),
        money: tr[2], capital: tr[3], orphan: tr[1].length < 2
      });
    }

    S = {
      tiles: tiles, terrs: oldTerrs, turn: data.turn, diff: data.diff,
      sel: null, selUnit: null, buy: null, over: false, busy: false,
      log: data.log.filter(function (e) { return e && typeof e.text === "string"; })
                    .map(function (e) { return { text: e.text, cls: e.cls || "" }; }),
      lastPlaced: null,
      undoStack: Array.isArray(data.undoStack)
        ? data.undoStack.filter(function (s) { return typeof s === "string"; }).slice(-40)
        : [],
      capitalPreference: null, order: data.order.slice()
    };
    computeTerrs();
    // Казна и столицы возвращаются точно как в сохранении, тем же способом,
    // что и при отмене хода: казна по составу территории, столица по клетке.
    var moneyByHexes = {};
    oldTerrs.forEach(function (t) {
      moneyByHexes[t.owner + "|" + t.hexes.slice().sort().join(";")] = t.money;
    });
    var capWanted = {};
    data.tiles.forEach(function (row) { if (row[4]) capWanted[row[0]] = true; });
    S.tiles.forEach(function (t) { t.capital = false; });
    S.terrs.forEach(function (terr) {
      var mk = terr.owner + "|" + terr.hexes.slice().sort().join(";");
      if (mk in moneyByHexes) terr.money = moneyByHexes[mk];
      if (terr.orphan) { terr.capital = null; return; }
      var want = null;
      terr.hexes.forEach(function (h) { if (!want && capWanted[h]) want = h; });
      if (want) terr.capital = want;
      if (terr.capital) tile(terr.capital).capital = true;
    });
    // Выбор восстанавливаем, только если он всё ещё осмыслен.
    if (data.sel && tile(data.sel)) S.sel = data.sel;
    if (data.selUnit && tile(data.selUnit)) {
      var su = tile(data.selUnit);
      if (su.owner === "player" && su.occ && su.occ.kind === "unit" && !su.occ.moved) S.selUnit = data.selUnit;
    }
    if (data.buy === "unit" || data.buy === "scarecrow") S.buy = data.buy;
    if (data.lastPlaced && tile(data.lastPlaced)) S.lastPlaced = data.lastPlaced;
    return true;
  }

  // main.js уже запустил новую партию; если есть валидное сохранение,
  // заменяем её сохранённой. Битое или законченное сохранение выбрасываем.
  var restored = false;
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) {
      restored = restore(JSON.parse(raw));
      if (!restored) localStorage.removeItem(KEY);
    }
  } catch (e) {
    try { localStorage.removeItem(KEY); } catch (e2) { /* ничего страшного */ }
  }

  // Кнопки сложности должны показывать сложность текущей партии.
  try {
    document.querySelectorAll("#diffSeg button").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-diff") === S.diff);
    });
  } catch (e) { /* косметика, не критично */ }

  // Сохраняем после каждого перерендера: все изменения состояния в игре
  // заканчиваются renderAll, а новая партия (кнопка New garden, Play again)
  // перезаписывает сохранение свежей партией.
  var origRenderAll = renderAll;
  renderAll = function () {
    origRenderAll();
    saveNow();
  };
  try {
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") saveNow();
    });
    window.addEventListener("pagehide", saveNow);
  } catch (e) { /* не критично */ }

  if (restored) renderAll();
  else saveNow(); // свежая партия тоже сохраняется: закрыл и открыл, сад тот же
})();
