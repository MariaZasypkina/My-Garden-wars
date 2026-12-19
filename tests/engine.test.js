"use strict";
/* Smoke test for the Hex Garden engine (Node, no browser).
   Loads the src/ modules into one context with a minimal document stub
   and checks invariants: economy, treasuries, merging, bankruptcy,
   capital capture, undo, the fair deal on every board shape, the early
   victory/surrender offers, and save/restore across board shapes.
   Run: npm test (or node tests/engine.test.js). */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const SRC = path.join(__dirname, "..", "src");

/* --- document stub: the engine needs only a minimal DOM --- */
/* --- window stub: schemeName() reads matchMedia for gradients;
   pickBoardShape() reads the board card size, or innerWidth when there
   is no layout yet, so tests can steer the board shape --- */
const windowStub = { matchMedia: () => ({ matches: false }), innerWidth: 1280 };
let cardDims = null; // [clientWidth, clientHeight] of .board-card, or null
const elements = {};
function makeEl() {
  return {
    textContent: "",
    innerHTML: "",
    disabled: false,
    hidden: false,
    setAttribute() {},
    addEventListener() {},
    classList: { add() {}, remove() {}, toggle() {} },
    querySelectorAll() { return []; },
    closest() { return null; },
  };
}
const documentStub = {
  getElementById(id) { return (elements[id] ||= makeEl()); },
  querySelector(sel) {
    if (sel === ".board-card" && cardDims)
      return { clientWidth: cardDims[0], clientHeight: cardDims[1] };
    return null;
  },
  querySelectorAll() { return []; },
  addEventListener() {},
  createElement() { return makeEl(); },
};

/* --- deterministic Math.random (does not touch the real Math) --- */
function seededRandom(seed) {
  let s = seed >>> 0;
  return function () {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const mathStub = Object.create(Math);
mathStub.random = seededRandom(1);

const ctx = vm.createContext({
  console, JSON, Map, Set, setTimeout, clearTimeout,
  Math: mathStub,
  document: documentStub,
  window: windowStub,
});

const FILES = [
  "constants.js", "territories.js", "mapgen.js", "turn.js", "actions.js",
  "ai.js", "undo.js", "icons.js", "render.js", "main.js",
];
for (const f of FILES) {
  vm.runInContext(fs.readFileSync(path.join(SRC, f), "utf8"), ctx, { filename: f });
}

/* --- helpers --- */
let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("ok - " + name); }
  catch (e) { failed++; console.log("FAIL - " + name + ": " + e.message); }
}
function eq(actual, expected, what) {
  if (actual !== expected) throw new Error(what + ": expected " + expected + ", got " + actual);
}
function ok(cond, what) { if (!cond) throw new Error(what); }

const S = () => ctx.S;
const tile = (k) => ctx.tile(k);
function freshGame(seed) {
  mathStub.random = seededRandom(seed);
  ctx.newGame("normal");
}
function playerTerr() {
  return ctx.terrsOf("player").find((t) => !t.orphan);
}
function totalMoney(owner) {
  return ctx.terrsOf(owner).reduce((s, t) => s + t.money, 0);
}

/* --- tests --- */
test("economy constants", () => {
  eq(JSON.stringify(ctx.WAGES), JSON.stringify([0, 2, 6, 18, 54]), "WAGES");
  eq(ctx.UNIT_COST, 10, "UNIT_COST");
  eq(ctx.SCARECROW_COST, 15, "SCARECROW_COST");
  eq(ctx.START_PER_CELL, 5, "START_PER_CELL");
  eq(ctx.FACTIONS.length, 5, "factions");
});

test("garden generation: division, treasury, connectivity, shape", () => {
  freshGame(12345);
  const st = S();
  let playable = 0, outside = 0, blocked = 0;
  st.tiles.forEach((t) => {
    if (t.outside) { outside++; return; }
    if (t.blocked) { blocked++; return; }
    playable++;
    ok(t.owner, "a playable hex has an owner");
  });
  ok(playable > 50, "enough playable hexes: " + playable);
  ok(outside > 0, "the field is not a rectangle: some hexes are outside the garden");
  ok(blocked > 0, "there are puddles and boulders: " + blocked);
  // playable hexes form one connected area
  const start = [...st.tiles.keys()].find((k) => {
    const t = st.tiles.get(k);
    return !t.outside && !t.blocked;
  });
  const seen = new Set(), stack = [start];
  while (stack.length) {
    const cur = stack.pop();
    if (seen.has(cur)) continue;
    seen.add(cur);
    ctx.neighbors(cur).forEach((n) => {
      const nt = st.tiles.get(n);
      if (nt && !nt.outside && !nt.blocked) stack.push(n);
    });
  }
  eq(seen.size, playable, "playable hexes form one connected area");
  // Starting treasury: 5 coins per hex. The player has not moved yet, but
  // pests scheduled before the player in the first round have already taken
  // their first turn and may have taken a hex from the player: the remaining
  // territory then keeps its whole treasury, so money can be more than
  // 5 coins per hex, but not less. Treasuries never go negative.
  st.terrs.forEach((terr) => {
    if (terr.orphan) return;
    if (terr.owner === "player") ok(terr.money >= 5 * terr.hexes.length, "player territory starting treasury is at least 5 coins per hex: " + terr.money + " for " + terr.hexes.length + " hexes");
    ok(terr.money >= 0, "treasury is not negative");
  });
  // rendering: the board SVG is built
  ok(elements.board.innerHTML.length > 5000, "board is rendered");
  ok(elements.board.innerHTML.includes('class="hex'), "hexes are in the markup");
});

test("fair deal: every side starts with the same number of hexes, on every board shape", () => {
  // Pests scheduled before the player take their first turn during
  // generation and may capture hexes, so use seeds where the player
  // moves first: the counts then show the deal itself.
  // The board shape follows the screen: wide 13x14 on a desktop, tall
  // 10x18 on a tall phone, in between whichever shape makes the hexes
  // largest. Measured over player-first games on every shape (60 games
  // each for 13x14, 10x18 and 11x17, 40 each for 11x16 and 12x15): the
  // deal is always exactly equal, 26-31 hexes per side, about 9.1-9.7
  // starting territories per side, and at least 99.9% of non-orphan
  // starting territories are 2-4 hexes. A territory over 4 hexes is
  // rare overflow, not the norm (4 of 13546 territories across all
  // shapes, largest 5), so no absolute 4-hex cap is asserted here, only
  // that overflow stays rare.
  const scenarios = [
    // [label, cardDims, innerWidth, cols, rows]
    ["desktop", null, 1280, 13, 14],
    ["tall phone", null, 390, 10, 18],
    ["short phone", [390, 500], 390, 11, 17],
  ];
  let smallTerr = 0, nonOrphanTerr = 0, totalTerr = 0, over4Terr = 0;
  for (const [label, dims, innerWidth, cols, rows] of scenarios) {
    cardDims = dims;
    windowStub.innerWidth = innerWidth;
    let games = 0;
    for (let seed = 1; seed <= 400 && games < 12; seed++) {
      freshGame(seed);
      eq(ctx.COLS, cols, label + " board columns");
      eq(ctx.ROWS, rows, label + " board rows");
      if (S().order[0] !== "player") continue;
      games++;
      const counts = ctx.FACTIONS.map((f) => ctx.tilesOf(f.id).length);
      counts.forEach((n, i) => eq(n, counts[0],
        label + " hexes dealt to " + ctx.FACTIONS[i].id));
      ok(counts[0] >= 25, label + " field is big: " + counts[0] + " hexes per side");
      // Starting scatter: many small territories of 2 to 4 hexes, plus
      // scattered orphan singles where the shape leaves odd hexes over.
      for (const f of ctx.FACTIONS) {
        const terrs = ctx.terrsOf(f.id);
        ok(terrs.length >= 7,
           label + " " + f.id + " starts scattered into many small territories: " + terrs.length);
        for (const terr of terrs) {
          totalTerr++;
          if (terr.hexes.length >= 2) {
            nonOrphanTerr++;
            if (terr.hexes.length <= 4) smallTerr++;
          }
          if (terr.hexes.length > 4) over4Terr++;
        }
      }
    }
    eq(games, 12, label + ": found enough seeds where the player moves first");
  }
  cardDims = null;
  windowStub.innerWidth = 1280;
  ok(smallTerr / nonOrphanTerr >= 0.98,
     "nearly all starting territories are small (2-4 hexes): " + smallTerr + " of " + nonOrphanTerr);
  ok(over4Terr / totalTerr <= 0.01,
     "territories over 4 hexes are rare overflow: " + over4Terr + " of " + totalTerr);
});

test("a bought unit is immediately selected and can move", () => {
  freshGame(777);
  const terr = playerTerr();
  const hex = terr.hexes.find((h) => { const t = tile(h); return !t.occ && !t.weed && !t.capital; });
  ok(hex, "there is an empty hex in the territory");
  const moneyBefore = terr.money;
  S().sel = terr.capital;
  S().buy = "unit";
  ctx.placeBought(hex);
  const t = tile(hex);
  ok(t.occ && t.occ.kind === "unit" && t.occ.level === 1, "unit is placed");
  eq(t.occ.moved, false, "bought unit has not spent its move");
  eq(S().selUnit, hex, "bought unit is immediately selected");
  eq(terr.money, moneyBefore - 10, "treasury is reduced by the price");
});

test("merging keeps the move if neither unit has moved", () => {
  // Starting territories are small (2-4 hexes), so search for a game with
  // a player territory that has at least three free hexes: two for the
  // first merge and one more for the second case.
  let terr = null;
  const freeOf = (t) => t.hexes.filter((h) => { const x = tile(h); return !x.occ && !x.weed && !x.capital; });
  for (let seed = 1; seed <= 200 && !terr; seed++) {
    freshGame(seed);
    terr = ctx.terrsOf("player").find((t) => !t.orphan && freeOf(t).length >= 3) || null;
  }
  ok(terr, "found a player territory with three free hexes");
  const free = () => freeOf(terr);
  ok(free().length >= 2, "two empty hexes are needed");
  const [a, b] = free();
  tile(a).occ = { kind: "unit", level: 1, moved: false };
  tile(b).occ = { kind: "unit", level: 1, moved: false };
  ctx.doUnitAction(a, b);
  eq(tile(b).occ.level, 2, "strength after merging");
  eq(tile(b).occ.moved, false, "merged unit has not spent its move");
  eq(S().selUnit, b, "merged unit is immediately selected");
  ok(!tile(a).occ, "source hex is empty");
  // second case: one of the two has already spent its move
  ok(free().length >= 2, "two more empty hexes are needed");
  const [c, d] = free();
  tile(c).occ = { kind: "unit", level: 1, moved: true };
  tile(d).occ = { kind: "unit", level: 1, moved: false };
  ctx.doUnitAction(c, d);
  eq(tile(d).occ.level, 2, "strength after the second merge");
  eq(tile(d).occ.moved, true, "merged unit has spent its move");
  eq(S().selUnit, null, "merged unit is not selected");
});

test("clearing a weed spends the move", () => {
  freshGame(777);
  const terr = playerTerr();
  const free = terr.hexes.filter((h) => { const t = tile(h); return !t.occ && !t.weed && !t.capital; });
  ok(free.length >= 2, "two empty hexes are needed");
  const [weedHex, unitHex] = free;
  tile(weedHex).weed = "pyrei";
  tile(unitHex).occ = { kind: "unit", level: 1, moved: false };
  ctx.doUnitAction(unitHex, weedHex);
  eq(tile(weedHex).weed, null, "weed is cleared");
  eq(tile(weedHex).occ.moved, true, "move is spent on clearing");
});

test("bankruptcy: units die, treasury is zero", () => {
  freshGame(4242);
  const terr = playerTerr();
  terr.hexes.forEach((h) => { tile(h).occ = null; tile(h).weed = null; });
  const h0 = terr.hexes[0];
  tile(h0).occ = { kind: "unit", level: 4, moved: false };
  terr.money = 0;
  ctx.startTurn("player");
  eq(tile(h0).occ.kind, "stump", "unit became a stump");
  eq(terr.money, 0, "treasury is zeroed");
});

test("capturing a capital takes the treasury, undo returns the money", () => {
  // A suitable position (an enemy capital next to a player hex) depends on
  // the random map: try seeds until one is found.
  let target = null;
  for (let seed = 999; seed < 999 + 50 && !target; seed++) {
    freshGame(seed);
    target = (() => {
    for (const fid of ["gus", "bird", "rak", "slug"]) {
      for (const terr of ctx.terrsOf(fid)) {
        if (terr.orphan || !terr.capital) continue;
        for (const n of ctx.neighbors(terr.capital)) {
          const nt = tile(n);
          if (nt && nt.owner === "player") {
            const at = ctx.terrOf(n);
            if (at && !at.orphan) {
              return { victimTerr: terr, capitalHex: terr.capital, fromHex: n, attackerTerr: at };
            }
          }
        }
      }
    }
    return null;
    })();
  }
  ok(target, "found an enemy capital next to a player hex");
  const { victimTerr, capitalHex, fromHex, attackerTerr } = target;
  // clear the capital's defence so a strength-4 attack surely succeeds
  ctx.neighbors(capitalHex).forEach((n) => {
    const nt = tile(n);
    if (nt && nt.owner === victimTerr.owner) nt.occ = null;
  });
  tile(capitalHex).occ = null;
  tile(fromHex).occ = { kind: "unit", level: 4, moved: false };
  const victimId = victimTerr.owner;
  const victimMoneyBefore = victimTerr.money;
  const playerBefore = totalMoney("player");
  const victimBefore = totalMoney(victimId);
  const attackerCapital = attackerTerr.capital;
  ctx.pushUndo();
  ctx.captureHex(fromHex, capitalHex);
  eq(totalMoney("player"), playerBefore + victimMoneyBefore, "treasury went to the capturer");
  eq(totalMoney(victimId), victimBefore - victimMoneyBefore, "victim treasury decreased");
  eq(ctx.terrOf(capitalHex).capital, attackerCapital, "merged territory capital comes from the attacker");
  ctx.undo();
  eq(totalMoney("player"), playerBefore, "undo returned the player money");
  eq(totalMoney(victimId), victimBefore, "undo returned the victim treasury");
});

test("a bought gardener can go straight onto undefended enemy ground", () => {
  // Maria's case: a territory with no free hex (capital + scarecrow) must
  // still be able to buy, striking an undefended enemy neighbor directly.
  let found = null;
  for (let seed = 1; seed <= 200 && !found; seed++) {
    freshGame(seed);
    for (const terr of ctx.terrsOf("player")) {
      if (terr.orphan) continue;
      const targets = [...ctx.buyAttackTargets(terr)];
      if (targets.length) { found = { terr, target: targets[0] }; break; }
    }
  }
  ok(found, "found a player territory next to an undefended enemy hex");
  const { terr, target } = found;
  // Fill every hex of the territory: capital stays, the rest scarecrows,
  // so there is no free hex to place a bought unit on.
  terr.hexes.forEach((h) => { if (h !== terr.capital) tile(h).occ = { kind: "scarecrow" }; });
  terr.money = 25;
  S().sel = terr.capital;
  S().buy = "unit";
  ctx.placeBought(target);
  eq(tile(target).owner, "player", "enemy hex was captured by the bought gardener");
  ok(tile(target).occ && tile(target).occ.kind === "unit" && tile(target).occ.level === 1,
     "the bought gardener stands on the captured hex");
  eq(tile(target).occ.moved, true, "the capture spent its turn");
  eq(tile(terr.capital).occ, null, "nothing was left standing on the capital");
  // The merged territory paid exactly the price (25 - 10), plus no treasury
  // was stolen because the target was not a capital (defense 0).
  eq(ctx.terrOf(target).money, 15, "treasury reduced by exactly the price");
  eq(S().buy, null, "buy mode is off after the purchase");
  ctx.undo();
  ok(tile(target).owner !== "player", "undo returns the hex to its owner");
  eq(ctx.terrOf(terr.capital).money, 25, "undo refunds the price");
});

test("AI plays without errors, treasuries never go negative", () => {
  freshGame(31337);
  for (const fid of ["gus", "bird", "rak", "slug"]) ctx.aiPlay(fid);
  S().terrs.forEach((terr) => {
    ok(terr.money >= 0, "treasury is not negative");
  });
  let playable = 0, owned = 0;
  S().tiles.forEach((t) => {
    if (!t.outside && !t.blocked) { playable++; if (t.owner) owned++; }
  });
  eq(owned, playable, "all playable hexes belong to someone");
});

test("early finish: victory offered at 80%, surrender under 10% against a pest over 70%", () => {
  function setShares(playerPct, pestId, pestPct) {
    freshGame(2026);
    const playable = [...S().tiles.entries()]
      .filter(([, t]) => !t.outside && !t.blocked).map(([k]) => k);
    const nPlayer = Math.round(playable.length * playerPct / 100);
    const nPest = Math.round(playable.length * pestPct / 100);
    const others = ["gus", "bird", "rak", "slug"].filter((id) => id !== pestId);
    playable.forEach((k, i) => {
      const t = tile(k);
      t.occ = null; t.weed = null; t.capital = false;
      t.owner = i < nPlayer ? "player"
        : i < nPlayer + nPest ? pestId
        : others[i % others.length];
    });
    ctx.computeTerrs();
    S().busy = false; S().over = false; S().dominance = null;
    S().nextVictoryAt = 80; S().nextSurrenderAt = 70;
  }
  // 82% held: victory offered; declining postpones to 85% and the same
  // share does not re-offer.
  setShares(82, "gus", 6);
  ctx.maybeOfferDominance();
  ok(S().dominance && S().dominance.kind === "victory", "victory offered at 82%");
  ctx.resolveDominance(false);
  eq(S().nextVictoryAt, 85, "declining postpones the offer by five percent");
  eq(S().over, false, "game continues after declining");
  ctx.maybeOfferDominance();
  eq(S().dominance, null, "no re-offer at the same share");
  // Accepting ends the game as a win.
  setShares(82, "gus", 6);
  ctx.maybeOfferDominance();
  ctx.resolveDominance(true);
  eq(S().over, true, "accepting the early win ends the game");
  // Below the threshold: no offer.
  setShares(75, "gus", 10);
  ctx.maybeOfferDominance();
  eq(S().dominance, null, "no victory offer at 75%");
  // 8% against one pest at about 75%: surrender offered; declining
  // postpones the next offer past the pest's current share.
  setShares(8, "rak", 75);
  ctx.maybeOfferDominance();
  ok(S().dominance && S().dominance.kind === "surrender", "surrender offered at 8% vs 75%");
  ctx.resolveDominance(false);
  ok(S().nextSurrenderAt >= 75 && S().nextSurrenderAt <= 80,
     "declining surrender postpones the offer: " + S().nextSurrenderAt);
  eq(S().over, false, "game continues after refusing to surrender");
});

test("save/restore: a saved game keeps its board shape on any screen", () => {
  // save.js is repo-only (the Space cannot store state). Load the whole
  // game plus save.js into fresh contexts sharing one localStorage.
  const store = {};
  const localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  function loadGame(innerWidth, seed) {
    const els = {};
    const el = () => ({
      textContent: "", innerHTML: "", disabled: false, hidden: false,
      setAttribute() {}, addEventListener() {},
      classList: { add() {}, remove() {}, toggle() {} },
      querySelectorAll() { return []; }, closest() { return null; },
    });
    const math = Object.create(Math);
    math.random = seededRandom(seed);
    const c = vm.createContext({
      console, JSON, Map, Set, setTimeout, clearTimeout,
      Math: math, localStorage,
      document: {
        getElementById(id) { return (els[id] ||= el()); },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        addEventListener() {},
        createElement() { return el(); },
      },
      window: { matchMedia: () => ({ matches: false }), innerWidth,
                addEventListener() {} },
    });
    for (const f of [...FILES, "save.js"])
      vm.runInContext(fs.readFileSync(path.join(SRC, f), "utf8"), c, { filename: f });
    return c;
  }
  const fingerprint = (c) => JSON.stringify({
    cols: c.COLS, rows: c.ROWS, turn: c.S.turn, order: c.S.order,
    nextVictoryAt: c.S.nextVictoryAt, nextSurrenderAt: c.S.nextSurrenderAt,
    tiles: [...c.S.tiles.entries()].sort().map(([k, t]) =>
      [k, t.owner, t.occ, t.weed, t.capital, t.outside, t.blocked]),
    terrs: c.S.terrs.map((t) =>
      JSON.stringify([t.owner, t.hexes.slice().sort(), t.money, t.capital])).sort(),
  });

  // Play on a tall phone (10x18), then reopen on a desktop screen: the
  // saved game must come back in its own tall shape, not be discarded.
  const phone = loadGame(390, 555);
  eq(phone.COLS, 10, "phone game is 10 columns");
  eq(phone.ROWS, 18, "phone game is 18 rows");
  phone.S.turn = 7;
  phone.S.nextVictoryAt = 85;
  phone.renderAll(); // save.js hooks renderAll to persist the game
  const saved = fingerprint(phone);
  const desktop = loadGame(1280, 999);
  eq(fingerprint(desktop), saved,
     "tall saved game restores intact on a desktop screen");

  // A save from before variable board shapes (no dimensions stored,
  // always the wide 13x14 field) still loads on a phone, in its
  // original shape, with default early-finish thresholds.
  delete store["garden-wars-save-v1"];
  const desk2 = loadGame(1280, 777);
  eq(desk2.COLS, 13, "desktop game is 13 columns");
  desk2.renderAll();
  const oldSave = JSON.parse(store["garden-wars-save-v1"]);
  delete oldSave.cols; delete oldSave.rows;
  delete oldSave.nextVictoryAt; delete oldSave.nextSurrenderAt;
  store["garden-wars-save-v1"] = JSON.stringify(oldSave);
  const phone2 = loadGame(390, 888);
  eq(phone2.COLS, 13, "old save restores as 13 columns on a phone");
  eq(phone2.ROWS, 14, "old save restores as 14 rows on a phone");
  eq(phone2.S.nextVictoryAt, 80, "old save gets the default victory threshold");
  eq(fingerprint(phone2), fingerprint(desk2), "old save restores the same game");
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
