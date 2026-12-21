// Issue #2570 (part 1 of #2482): a core event changes the icons of the personnel you command. Condition Red: "Each of
// your [Stf] personnel loses [Stf] and gains [Cmd]." Unimatrix Zero: "Each unique personnel you command gains [AU]."
// The table view applies the changes as it builds each personnel in play, so every reader of its icons sees them; the
// instance's printed `card` is unchanged. The events are real rows of the card data; the personnel are invented.
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { cardDefinitionOf } from '../../../lib/cards';
import { rowsByTitle, type ModifierRow } from '../../../lib/modifiers';
import { personnel } from '../../../lib/tableView';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const row = (name: string) => {
  const found = cardData.find((c) => c.originalName === name);
  if (!found) throw new Error(`no card ${name}`);
  return found;
};
const person = (id: string, icons: string, unique: boolean): CardInstance => ({
  id,
  card: { type: 'personnel', name: `person ${id}`, originalName: `Person ${id}`, icons, unique: unique ? 'Y' : '', skills: 'Diplomacy' },
  face: 'up',
});
// A planet mission (Moab IV) with an away team of `team`, and `core` in the core.
const table = (core: string[], team: CardInstance[]): TableState => ({
  ...initialTableState,
  core: core.map((name, i) => ({ id: `e${i}`, card: row(name), face: 'up' })),
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? { id: 'm0', card: row('Moab IV Avert Danger'), face: 'up' as const } : null,
    ships: [],
    awayTeam: i === 0 ? team : [],
    underMission: [],
  })),
});
const iconsOf = (t: TableState, id: string) => tableViewOf(t).missions[0].awayTeam.find((c) => c.id === id)!;

describe('Condition Red (#2570)', () => {
  const CLAUSE = 'Each of your [Stf] personnel loses [Stf] and gains [Cmd].';

  it('quotes its clause', () => {
    expect(cardDefinitionOf('Condition Red')?.abilities.some((a) => a.clause === CLAUSE)).toBe(true);
    expect(String(row('Condition Red').gametext)).toContain(CLAUSE.toLowerCase());
  });

  it('gives each [Stf] personnel [Cmd] in place of [Stf], in its traits and its row', () => {
    const staff = person('p0', '[Stf][TNG]', true);
    const t = table(['Condition Red'], [staff, person('p1', '[TNG]', true)]);
    const p0 = iconsOf(t, 'p0');
    expect(p0.icons).toEqual(['[tng]', '[cmd]']);
    expect(p0.row.icons).toBe('[tng][cmd]');
    expect(iconsOf(t, 'p1').icons).toEqual(['[tng]']);
    const view = tableViewOf(t);
    expect(personnel(view, { unstopped: true, icon: '[cmd]' }).map((p) => p.id)).toEqual(['p0']);
    expect(personnel(view, { unstopped: true, icon: '[stf]' })).toEqual([]);
    // The printed card is unchanged, which a save matches against the deck.
    expect(staff.card?.icons).toBe('[Stf][TNG]');
  });

  it('changes nothing with no copy in the core', () => {
    expect(iconsOf(table([], [person('p0', '[Stf]', true)]), 'p0').icons).toEqual(['[stf]']);
  });

  it("carries the change into the bot's rows of an attempt", () => {
    const input = pileTableInputOf(table(['Condition Red'], [person('p0', '[Stf]', true)]), 0);
    expect(String(input.cards.find((c) => c.id === 'p0')?.card?.icons)).toBe('[cmd]');
  });
});

describe('Unimatrix Zero (#2570)', () => {
  const CLAUSE = 'Each unique personnel you command gains [AU].';

  it('quotes its clause', () => {
    expect(cardDefinitionOf('Unimatrix Zero')?.abilities.some((a) => a.clause === CLAUSE)).toBe(true);
    expect(String(row('Unimatrix Zero').gametext)).toContain(CLAUSE.toLowerCase());
  });

  it('gives each unique personnel [AU] once, and a non-unique one none', () => {
    const t = table(['Unimatrix Zero', 'Unimatrix Zero'], [person('p0', '[Bor]', true), person('p1', '[Bor]', false)]);
    expect(iconsOf(t, 'p0').icons).toEqual(['[bor]', '[au]']);
    expect(iconsOf(t, 'p1').icons).toEqual(['[bor]']);
    expect(personnel(tableViewOf(t), { unstopped: true, icon: '[au]' }).map((p) => p.id)).toEqual(['p0']);
  });
});

describe('the icons quantity', () => {
  it('refuses a row with a condition, which the view would read while it builds', () => {
    const r: ModifierRow = {
      title: 'Invented Event',
      source: 'core',
      target: 'commanded',
      changes: { icons: { who: {}, gain: ['[au]'] } },
      condition: { text: 'while', holds: () => true },
    } as unknown as ModifierRow;
    expect(() => rowsByTitle([r])).toThrow(/icons with a condition/);
  });
});
