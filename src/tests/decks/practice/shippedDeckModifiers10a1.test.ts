// Issue #2968 (part 1 of #2842): the modifier rows of three ships and an event of the shipped decks.
// - Biological Distinctiveness: "To play this event, you must command three [Bor] personnel."
// - Vidiian Grappling Claw: "Damage - This ship is attributes -2."
// - Columbia The Second Warp Five Ship: "While the first mission you completed this game was a space mission, this ship
//   is attributes +1."
// - Travis Mayweather Space Boomer: "While this personnel is aboard your [SF] ship and the first mission you completed
//   this game was a space mission, that ship is Range +2."
// [SF], [Bor] and [Vid] are affiliations (#2739). The four titles are the published cards; every other card is invented.
import { readFileSync } from 'fs';
import { join } from 'path';
import { cardTitleOf } from '../../../lib/cardTitle';
import { cardDefinitionOf } from '../../../lib/cards';
import { shipAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { shipRangeOnTable } from '../../../app/decks/practice/shipRange';
import { ruleWarningsOf } from '../../../app/decks/practice/playRules';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const data = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '')));
  return rows.map((r) => {
    const row: Record<string, string> = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
    row.originalName = r[head.indexOf('Name')];
    return row;
  });
})();
const rowOf = (title: string) => {
  const row = data.find((r) => cardTitleOf(r.originalName) === title);
  if (!row) throw new Error(`no card ${title}`);
  return row;
};
const real = (id: string, title: string, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: rowOf(title) as unknown as CardInstance['card'],
  face: 'up',
  ...extra,
});
const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, affiliation: string) =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    affiliation,
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const ship = (id: string, affiliation: string, crew: CardInstance[] = [], extra: Partial<CardInstance> = {}) =>
  card(
    id,
    { type: 'ship', name: `ship ${id}`, originalName: `Ship ${id}`, range: '7', weapons: '7', shields: '6', affiliation },
    { crew, ...extra },
  );
const mission = (id: string, missiontype: string) =>
  card(id, { type: 'mission', name: `mission ${id}`, originalName: `Mission ${id}`, missiontype, quadrant: 'a', span: '2', points: '35' });

// Mission 0 is a space mission, mission 1 a planet mission; the ships are at mission 0.
function table(ships: CardInstance[], more: Partial<TableState> = {}): TableState {
  const missions = [mission('space', 's'), mission('planet', 'p')];
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: i === 0 ? ships : [],
      awayTeam: [],
      underMission: [],
    })),
    ...more,
  };
}
const read = (t: TableState, s: CardInstance) => ({ range: shipRangeOnTable(t, s, true), ...shipAttributesOnTable(t, s, true) });
const PRINTED = { range: 7, weapons: 7, shields: 6 };

describe('the order of the completed missions (#2968)', () => {
  it('adds each completed mission in order, and removes one that is no longer completed', () => {
    const complete = (t: TableState, missionIndex: number, completed = true) =>
      tableReducer(t, { type: 'setMissionCompleted', missionIndex, completed });
    const t = complete(complete(table([]), 1), 0);
    expect(t.completions).toEqual([1, 0]);
    expect(complete(t, 1, false).completions).toEqual([0]);
    expect('completions' in complete(complete(table([]), 0), 0, false)).toBe(false);
  });
});

describe('Columbia The Second Warp Five Ship (#2968)', () => {
  const columbia = () => real('col', 'Columbia The Second Warp Five Ship');
  const printed = (c: CardInstance) => ({
    range: Number(c.card.range),
    weapons: Number(c.card.weapons),
    shields: Number(c.card.shields),
  });

  it('is attributes +1 while the first mission completed was a space mission', () => {
    const c = columbia();
    const p = printed(c);
    expect(read(table([c], { completions: [0, 1] }), c)).toEqual({ range: p.range + 1, weapons: p.weapons + 1, shields: p.shields + 1 });
  });

  it('keeps its printed attributes when the first was a planet mission, or with none completed', () => {
    const c = columbia();
    expect(read(table([c], { completions: [1, 0] }), c)).toEqual(printed(c));
    expect(read(table([c]), c)).toEqual(printed(c));
  });

  it('reads the completion the reducer records', () => {
    const c = columbia();
    const t = tableReducer(table([c]), { type: 'setMissionCompleted', missionIndex: 0, completed: true });
    expect(read(t, c).range).toBe(printed(c).range + 1);
  });
});

describe('Travis Mayweather Space Boomer (#2968)', () => {
  const travis = () => real('travis', 'Travis Mayweather Space Boomer');

  it('makes the [SF] ship he is aboard Range +2 while the first mission completed was a space mission', () => {
    const s = ship('nx', 'starfleet', [travis()]);
    expect(read(table([s], { completions: [0] }), s)).toEqual({ ...PRINTED, range: 9 });
  });

  it('gives nothing after a planet mission first, with none completed, or aboard a ship of another affiliation', () => {
    const s = ship('nx', 'starfleet', [travis()]);
    expect(read(table([s], { completions: [1, 0] }), s)).toEqual(PRINTED);
    expect(read(table([s]), s)).toEqual(PRINTED);
    const fed = ship('fed', 'federation', [travis()]);
    expect(read(table([fed], { completions: [0] }), fed)).toEqual(PRINTED);
  });
});

describe('Vidiian Grappling Claw (#2968)', () => {
  it('makes the ship it is placed on attributes -2', () => {
    const s = ship('victim', 'klingon', [], { placedOn: [real('claw', 'Vidiian Grappling Claw')] });
    expect(read(table([s]), s)).toEqual({ range: 5, weapons: 5, shields: 4 });
    const bare = ship('bare', 'klingon');
    expect(read(table([bare]), bare)).toEqual(PRINTED);
  });
});

describe('Biological Distinctiveness (#2968)', () => {
  it('quotes its play requirement, and the rule check warns on a play with two [Bor] personnel', () => {
    const def = cardDefinitionOf('Biological Distinctiveness')!;
    expect(def.abilities[0].clause).toBe('To play this event, you must command three [Bor] personnel.');
    const warningsWith = (n: number) => {
      const drones = Array.from({ length: n }, (_, i) => person(`drone${i}`, 'borg'));
      const t = table([ship('cube', 'borg', drones)], { hand: [real('bd', 'Biological Distinctiveness')] });
      return ruleWarningsOf(t, t.hand[0], 'core', true).filter((w) => w.rule === 'playRequirement');
    };
    expect(warningsWith(3)).toEqual([]);
    expect(warningsWith(2)).toEqual([
      { rule: 'playRequirement', title: 'Biological Distinctiveness', condition: 'you must command three [Bor] personnel' },
    ]);
  });
});
