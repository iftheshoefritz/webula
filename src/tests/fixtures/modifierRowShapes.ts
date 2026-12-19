// The shapes of the modifier rows (#2000), for the equality harness of their move into the card definitions: each
// row with every function replaced by its outputs on the contexts of seeded random tables and the fixture tables,
// digested. A change reads its `AmountContext`s, a span change and a quadrant waiver their moves, and a condition
// its views, so the outputs mean something, as the `VIEW_ARGS` of the Defiant test do not for an amount.
// `modifierRowShapes.json` holds the digests of the rows on `main` before the move.
import { createHash } from 'crypto';
import { tableViewOf } from '../../app/decks/practice/tableView';
import { rangeOf, type AmountContext, type ModifierRow, type MoveContext } from '../../lib/modifiers';
import type { TableView, ViewCard, ViewMission, ViewShip, ViewTableCard } from '../../lib/tableView';
import { fixtureTables, modifierTable } from './modifierTables';

interface Contexts {
  views: TableView[];
  amounts: AmountContext[];
  moves: MoveContext[];
}

/** The contexts of the views of `tables`: every source of a group, a ship row, a mission and the core on each target there. */
export function contextsOf(tables: readonly Parameters<typeof tableViewOf>[0][]): Contexts {
  const views = tables.map((t) => tableViewOf(t));
  const amounts: AmountContext[] = [];
  const moves: MoveContext[] = [];
  for (const view of views) {
    const range = (s: Parameters<typeof rangeOf>[1]) => rangeOf(view, s);
    const shared = (slot: ViewMission): ViewCard[] => [...(slot.card ? [slot.card] : []), ...slot.placedOn, ...view.core];
    for (const slot of view.missions) {
      const groups: [ViewTableCard[], ViewShip | undefined][] = [
        [slot.awayTeam, undefined],
        ...slot.ships.map((s): [ViewTableCard[], ViewShip] => [s.crew, s]),
      ];
      for (const [group, ship] of groups) {
        for (const target of group) {
          for (const source of [...group, ...(ship ? [ship] : []), ...shared(slot)]) {
            amounts.push({ view, source, target, slot, group, ship, rangeOf: range });
          }
        }
      }
      for (const ship of slot.ships) {
        for (const source of [ship, ...ship.crew, ...ship.placedOn, ...shared(slot)])
          amounts.push({ view, source, target: ship, slot, ship, rangeOf: range });
      }
    }
    const cards = view.missions.flatMap((m) => (m.card ? [m.card] : []));
    const ships = view.missions.flatMap((m) => m.ships);
    for (const ship of ships) {
      for (const from of cards) {
        for (const to of cards) {
          if (from === to) continue;
          for (const source of [from, to, ship, ...view.core]) moves.push({ source, from, to, ship, view });
        }
      }
    }
  }
  return { views, amounts, moves };
}

/** The seeded tables of `titles` (lowercased) and the fixture tables. */
export const shapeContexts = (titles: readonly string[]): Contexts =>
  contextsOf([...Array.from({ length: 12 }, (_, seed) => modifierTable(seed + 1, titles)), ...fixtureTables().map(([, t]) => t)]);

const AMOUNT_KEYS = new Set(['integrity', 'cunning', 'strength', 'range', 'weapons', 'shields', 'count', 'where']);

const attempt = (f: () => unknown): unknown => {
  try {
    const v = f();
    return v === undefined ? null : v;
  } catch (e) {
    return { throws: String(e) };
  }
};

// `value` with each function replaced by its outputs on the contexts its key reads.
function shapeOf(value: unknown, c: Contexts, key: string): unknown {
  if (typeof value === 'function') {
    const f = value as (...a: unknown[]) => unknown;
    if (AMOUNT_KEYS.has(key)) return c.amounts.map((a) => attempt(() => f(a)));
    if (key === 'holds' || key === 'text') return c.views.map((v) => attempt(() => f(v)));
    if (key === 'quadrantWaiver' || key === 'reduce') return c.moves.map((m) => attempt(() => f(m)));
    if (key === 'set') return c.moves.map((m) => [0, 3, 4, 5, 8].map((total) => attempt(() => f(m, total))));
    throw new Error(`no contexts for the function "${key}"`);
  }
  if (Array.isArray(value)) return value.map((v) => shapeOf(v, c, key));
  // The keys sorted: `defineCard` stamps the title after the other keys of a row.
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, shapeOf(v, c, k)]),
    );
  return value === undefined ? null : value;
}

/** Each row of `rows`, in order: its title and the digest of its shape. */
export const rowShapesOf = (rows: readonly ModifierRow[], c: Contexts): { title: string; digest: string }[] =>
  rows.map((r) => ({
    title: r.title,
    digest: createHash('sha1')
      .update(JSON.stringify(shapeOf(r, c, '')))
      .digest('hex'),
  }));
