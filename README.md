# Garden Wars (Сад на гексах)

A turn-based strategy on a hexagonal field, following the rules of Slay in a garden theme:
you with your gardeners against four pest factions: caterpillars, birds, raccoons,
and slugs. Goal: capture the whole garden.

## How to run

Just open `index.html` in a browser (double-click). No build step:
this is a plain static page, it works from a local disk and on GitHub Pages.

## Rules (short version)

- Adjacent hexes of one owner form a territory. A territory of two or
  more hexes has a capital (yours is a cottage) and its own treasury: at the
  start of a turn the territory gains 1 coin for each hex without weeds and pays
  wages to its units.
- You can only buy a strength-1 gardener for 10 coins. Wages: 2, 6, 18, 54
  coins per turn for strength 1-4. Stronger units come only from merging two
  weaker ones (max strength 4).
- A bought unit acts immediately, in the same turn. A merge keeps the move if
  neither unit has spent its action yet. Clearing a weed or a stump spends the move.
- An attack succeeds only if the attacker's strength is strictly greater than
  the hex's defense. Defense: the unit's strength, scarecrow 2, den 1, stump 1,
  plus the same on adjacent hexes of the same owner.
- If a territory cannot pay its units' wages, all its units die, leaving stumps,
  and the treasury is zeroed.
- Our signature feature: capturing the enemy's capital takes the whole treasury
  of its territory. Simply cutting a territory only splits its treasury between
  the parts.
- Puddles and boulders are impassable: they cannot be captured or occupied. Every
  new garden has its own shape, it is not a rectangle.

## Project structure

- `index.html` — the game page (markup, rules, styles and scripts)
- `styles.css` — all styles
- `src/constants.js` — constants, factions, game state, helpers
- `src/territories.js` — territories, treasury, hex defense
- `src/mapgen.js` — garden generation (shape, puddles, boulders, initial split)
- `src/turn.js` — start of a side's turn and end of turn
- `src/actions.js` — hex capture, unit moves, purchases, clicks on the field
- `src/ai.js` — pest turns (AI)
- `src/undo.js` — undo
- `src/icons.js` — SVG icons for units, scarecrows, weeds, puddles, and boulders
- `src/render.js` — board and panel rendering
- `src/main.js` — event bindings and game start
- `tests/engine.test.js` — engine smoke test (Node)

## Tests

```sh
npm test
```
