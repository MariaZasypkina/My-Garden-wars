"use strict";
/* Дымовой тест движка «Сада на гексах» (Node, без браузера).
   Загружает модули src/ в один контекст с минимальной заглушкой document
   и проверяет инварианты: экономику, казну, слияние, банкротство,
   захват столицы и отмену. Запуск: npm test (или node tests/engine.test.js). */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const SRC = path.join(__dirname, "..", "src");

/* --- заглушка document: движку нужен только минимальный DOM --- */
/* --- заглушка window: schemeName() читает matchMedia для градиентов --- */
const windowStub = { matchMedia: () => ({ matches: false }) };
const elements = {};
function makeEl() {
  return {
    textContent: "",
    innerHTML: "",
    disabled: false,
    setAttribute() {},
    addEventListener() {},
    classList: { add() {}, remove() {}, toggle() {} },
    querySelectorAll() { return []; },
    closest() { return null; },
  };
}
const documentStub = {
  getElementById(id) { return (elements[id] ||= makeEl()); },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  addEventListener() {},
  createElement() { return makeEl(); },
};

/* --- детерминированный Math.random (не трогает настоящий Math) --- */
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

/* --- помощники --- */
let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("ok - " + name); }
  catch (e) { failed++; console.log("FAIL - " + name + ": " + e.message); }
}
function eq(actual, expected, what) {
  if (actual !== expected) throw new Error(what + ": ожидалось " + expected + ", получено " + actual);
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

/* --- тесты --- */
test("константы экономики", () => {
  eq(JSON.stringify(ctx.WAGES), JSON.stringify([0, 2, 6, 18, 54]), "WAGES");
  eq(ctx.UNIT_COST, 10, "UNIT_COST");
  eq(ctx.SCARECROW_COST, 15, "SCARECROW_COST");
  eq(ctx.START_PER_CELL, 5, "START_PER_CELL");
  eq(ctx.FACTIONS.length, 5, "фракций");
});

test("генерация сада: деление, казна, связность, форма", () => {
  freshGame(12345);
  const st = S();
  let playable = 0, outside = 0, blocked = 0;
  st.tiles.forEach((t) => {
    if (t.outside) { outside++; return; }
    if (t.blocked) { blocked++; return; }
    playable++;
    ok(t.owner, "у игровой клетки есть хозяин");
  });
  ok(playable > 50, "игровых клеток достаточно: " + playable);
  ok(outside > 0, "поле не прямоугольник: есть клетки вне сада");
  ok(blocked > 0, "есть лужи и валуны: " + blocked);
  // игровые клетки одним связным участком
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
  eq(seen.size, playable, "игровые клетки одним связным участком");
  // стартовая казна: 5 монет за клетку. У игрока ещё не было хода, но
  // вредители, которым выпало ходить раньше игрока в первом раунде, свой
  // первый ход уже сделали и могли отнять у игрока клетку: тогда остаток
  // территории сохраняет всю свою казну, поэтому денег может быть больше
  // 5 монет за клетку, но не меньше. Казна не уходит в минус.
  st.terrs.forEach((terr) => {
    if (terr.orphan) return;
    if (terr.owner === "player") ok(terr.money >= 5 * terr.hexes.length, "стартовая казна территории игрока не меньше 5 монет за клетку: " + terr.money + " при " + terr.hexes.length + " клетках");
    ok(terr.money >= 0, "казна не отрицательна");
  });
  // отрисовка: SVG поля собрана
  ok(elements.board.innerHTML.length > 5000, "поле отрисовано");
  ok(elements.board.innerHTML.includes('class="hex'), "гексы в разметке");
});

test("купленный юнит сразу выбран и может ходить", () => {
  freshGame(777);
  const terr = playerTerr();
  const hex = terr.hexes.find((h) => { const t = tile(h); return !t.occ && !t.weed && !t.capital; });
  ok(hex, "есть пустая клетка в территории");
  const moneyBefore = terr.money;
  S().sel = terr.capital;
  S().buy = "unit";
  ctx.placeBought(hex);
  const t = tile(hex);
  ok(t.occ && t.occ.kind === "unit" && t.occ.level === 1, "юнит поставлен");
  eq(t.occ.moved, false, "купленный юнит не потратил ход");
  eq(S().selUnit, hex, "купленный юнит сразу выбран");
  eq(terr.money, moneyBefore - 10, "казна уменьшена на цену");
});

test("слияние сохраняет ход, если оба не ходили", () => {
  freshGame(777);
  const terr = playerTerr();
  const free = () => terr.hexes.filter((h) => { const t = tile(h); return !t.occ && !t.weed && !t.capital; });
  ok(free().length >= 2, "нужны две пустые клетки");
  const [a, b] = free();
  tile(a).occ = { kind: "unit", level: 1, moved: false };
  tile(b).occ = { kind: "unit", level: 1, moved: false };
  ctx.doUnitAction(a, b);
  eq(tile(b).occ.level, 2, "сила после слияния");
  eq(tile(b).occ.moved, false, "слившийся не потратил ход");
  eq(S().selUnit, b, "слившийся сразу выбран");
  ok(!tile(a).occ, "исходная клетка пуста");
  // второй случай: один из двух уже потратил ход
  ok(free().length >= 2, "нужны ещё две пустые клетки");
  const [c, d] = free();
  tile(c).occ = { kind: "unit", level: 1, moved: true };
  tile(d).occ = { kind: "unit", level: 1, moved: false };
  ctx.doUnitAction(c, d);
  eq(tile(d).occ.level, 2, "сила после второго слияния");
  eq(tile(d).occ.moved, true, "слившийся потратил ход");
  eq(S().selUnit, null, "слившийся не выбран");
});

test("очистка сорняка тратит ход", () => {
  freshGame(777);
  const terr = playerTerr();
  const free = terr.hexes.filter((h) => { const t = tile(h); return !t.occ && !t.weed && !t.capital; });
  ok(free.length >= 2, "нужны две пустые клетки");
  const [weedHex, unitHex] = free;
  tile(weedHex).weed = "pyrei";
  tile(unitHex).occ = { kind: "unit", level: 1, moved: false };
  ctx.doUnitAction(unitHex, weedHex);
  eq(tile(weedHex).weed, null, "сорняк выполот");
  eq(tile(weedHex).occ.moved, true, "ход потрачен на очистку");
});

test("банкротство: юниты погибают, казна ноль", () => {
  freshGame(4242);
  const terr = playerTerr();
  terr.hexes.forEach((h) => { tile(h).occ = null; tile(h).weed = null; });
  const h0 = terr.hexes[0];
  tile(h0).occ = { kind: "unit", level: 4, moved: false };
  terr.money = 0;
  ctx.startTurn("player");
  eq(tile(h0).occ.kind, "stump", "юнит стал пеньком");
  eq(terr.money, 0, "казна обнулена");
});

test("захват столицы забирает казну, отмена возвращает деньги", () => {
  // Подходящая позиция (столица врага рядом с клеткой игрока) зависит от
  // случайной карты: перебираем семена, пока не найдём такую.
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
  ok(target, "нашлась столица врага рядом с клеткой игрока");
  const { victimTerr, capitalHex, fromHex, attackerTerr } = target;
  // расчистить защиту столицы, чтобы атака силой 4 точно прошла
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
  eq(totalMoney("player"), playerBefore + victimMoneyBefore, "казна перешла захватившему");
  eq(totalMoney(victimId), victimBefore - victimMoneyBefore, "у жертвы казна уменьшилась");
  eq(ctx.terrOf(capitalHex).capital, attackerCapital, "столица объединённой территории от атакующего");
  ctx.undo();
  eq(totalMoney("player"), playerBefore, "отмена вернула деньги игрока");
  eq(totalMoney(victimId), victimBefore, "отмена вернула казну жертвы");
});

test("ИИ играет без ошибок, казна не уходит в минус", () => {
  freshGame(31337);
  for (const fid of ["gus", "bird", "rak", "slug"]) ctx.aiPlay(fid);
  S().terrs.forEach((terr) => {
    ok(terr.money >= 0, "казна не отрицательна");
  });
  let playable = 0, owned = 0;
  S().tiles.forEach((t) => {
    if (!t.outside && !t.blocked) { playable++; if (t.owner) owned++; }
  });
  eq(owned, playable, "все игровые клетки кому-то принадлежат");
});

console.log(`\n${passed} пройдено, ${failed} провалено`);
process.exit(failed ? 1 : 0);
