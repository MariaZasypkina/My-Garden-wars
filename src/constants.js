"use strict";
/* ================= Data ================= */
/* Board shape is picked when a garden is created (see pickBoardShape):
   wide 13x14 on a desktop, tall 10x18 on a tall phone, and in between
   whichever shape makes the hexes largest on the screen at hand. Every
   shape holds about the same number of hexes, so the game itself, the
   fair deal and the small scattered territories, stays the same. */
var COLS = 13, ROWS = 14, HEX = 34;
var WAGES = [0, 2, 6, 18, 54];           // wages by unit strength
var UNIT_COST = 10, SCARECROW_COST = 15; // prices per Slay
var START_PER_CELL = 5;                  // starting coins per territory hex: 2 hexes = 10, 3 = 15, 4 = 20, etc.

var FACTIONS = [
  { id: "player", plural: "Gardeners", lair: "House",
    units: ["", "Gardener", "Skilled gardener", "Master gardener", "Head gardener"] },
  { id: "gus", plural: "Caterpillars", lair: "Cocoon",
    units: ["", "Caterpillar", "Big caterpillar", "Huge caterpillar", "Giant caterpillar"] },
  { id: "bird", plural: "Birds", lair: "Nest",
    units: ["", "Sparrow", "Starling", "Crow", "Hawk"] },
  { id: "rak", plural: "Raccoons", lair: "Burrow",
    units: ["", "Young raccoon", "Raccoon", "Big raccoon", "Raccoon chief"] },
  { id: "slug", plural: "Slugs", lair: "Slime nest",
    units: ["", "Slug", "Big slug", "Huge slug", "Giant slug"] }
];
var FIDX = {}; FACTIONS.forEach(function (f, i) { FIDX[f.id] = i; });
function faction(id) { return FACTIONS[FIDX[id]]; }

var WEED_NAMES = { pyrei: "Couch grass", oduv: "Dandelion" };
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
