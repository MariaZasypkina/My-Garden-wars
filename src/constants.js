
"use strict";
/* ================= Данные ================= */
var COLS = 9, ROWS = 10, HEX = 34;
var WAGES = [0, 2, 6, 18, 54];           // жалованье по силе юнита
var UNIT_COST = 10, SCARECROW_COST = 15; // цены по Slay
var START_PER_CELL = 5;                  // стартовые монеты за каждую клетку территории: 2 клетки = 10, 3 = 15, 4 = 20 и т.д.

var FACTIONS = [
  { id: "player", plural: "Садовники", lair: "Домик",
    units: ["", "Садовник", "Опытный садовник", "Мастер-садовник", "Главный садовник"] },
  { id: "gus", plural: "Гусеницы", lair: "Кокон",
    units: ["", "Гусеница", "Большая гусеница", "Огромная гусеница", "Гусеница-великан"] },
  { id: "bird", plural: "Птицы", lair: "Гнездо",
    units: ["", "Воробей", "Скворец", "Ворона", "Ястреб"] },
  { id: "rak", plural: "Еноты", lair: "Нора",
    units: ["", "Енотёнок", "Енот", "Большой енот", "Енот-вожак"] },
  { id: "slug", plural: "Слизни", lair: "Слизистое гнездо",
    units: ["", "Слизень", "Большой слизень", "Огромный слизень", "Слизень-великан"] }
];
var FIDX = {}; FACTIONS.forEach(function (f, i) { FIDX[f.id] = i; });
function faction(id) { return FACTIONS[FIDX[id]]; }

var WEED_NAMES = { pyrei: "Пырей", oduv: "Одуванчик" };
var DIFFS = {
  easy:   { aggr: 0.6, reserve: 4, passChance: 0.25, cut: 0 },
  normal: { aggr: 0.85, reserve: 2, passChance: 0.08, cut: 0.6 },
  hard:   { aggr: 1.0, reserve: 2, passChance: 0, cut: 1 }
};

var S = null;

function key(c, r) { return c + "," + r; }
function parseKey(k) { var p = k.split(","); return [+p[0], +p[1]]; }
function tile(k) { return S.tiles.get(k) || null; }
function rnd(n) { return Math.floor(Math.random() * n); }
function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function isPlayable(k) { var t = tile(k); return !!t && !t.outside && !t.blocked; }
function isEdge(k) {
  var cr = parseKey(k);
  if (cr[0] === 0 || cr[1] === 0 || cr[0] === COLS - 1 || cr[1] === ROWS - 1) return true;
  var ns = neighbors(k);
  if (ns.length < 6) return true;
  for (var i = 0; i < ns.length; i++) { if (!isPlayable(ns[i])) return true; }
  return false;
}

function neighbors(k) {
  var cr = parseKey(k), c = cr[0], r = cr[1];
  var odd = (r % 2) === 1;
  var d = odd
    ? [[1,0],[1,-1],[0,-1],[-1,0],[0,1],[1,1]]
    : [[1,0],[0,-1],[-1,-1],[-1,0],[-1,1],[0,1]];
  var out = [];
  for (var i = 0; i < d.length; i++) {
    var nc = c + d[i][0], nr = r + d[i][1];
    if (nc >= 0 && nc < COLS && nr >= 0 && nr < ROWS) out.push(key(nc, nr));
  }
  return out;
}
function dist(a, b) {
  if (a === b) return 0;
  var seen = new Set([a]), frontier = [a], d = 0;
  while (frontier.length) {
    d++; var next = [];
    for (var i = 0; i < frontier.length; i++) {
      var ns = neighbors(frontier[i]);
      for (var j = 0; j < ns.length; j++) {
        if (ns[j] === b) return d;
        if (!seen.has(ns[j])) { seen.add(ns[j]); next.push(ns[j]); }
      }
    }
    frontier = next;
  }
  return 99;
}

