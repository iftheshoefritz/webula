// Issue #2571 (part 2 of #2482): Spatial Reconfiguration, "Plays on your non-headquarters mission. This mission gains
// Region: Delphic Expanse and can be attempted by your [SF] personnel." The mission's row in play gains the Region
// (`inPlayRowOf`), so the view's Regions, the span of a move ("Order – Move a Ship", p. 10: two missions of one Region
// are 2 span closer) and the cost facts (Trellium-D's "for each Region: Delphic Expanse mission you command") see it.
// "can be attempted by your [SF] personnel" stays unmodelled (the owner's decision on #2482). The cards are real rows of
// the card data; the ship is invented.
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { costFactsOf } from '../../../app/decks/practice/costFacts';
import { moveSpanTotal } from '../../../app/decks/practice/shipRange';
import { cardDefinitionOf } from '../../../lib/cards';
import { REGION_SPAN, rowsByTitle, type ModifierRow } from '../../../lib/modifiers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TITLE = 'Spatial Reconfiguration';
const CLAUSE = 'This mission gains Region: Delphic Expanse';
const row = (name: string) => {
  const found = cardData.find((c) => c.originalName === name);
  if (!found) throw new Error(`no card ${name}`);
  return found;
};
const event = (): CardInstance => ({ id: 'e0', card: row(TITLE), face: 'up' });
// Slot 0: Moab IV, with the event placed on it when `placed`; slot 1: Vokau Belt, a printed Delphic Expanse mission.
const table = (placed: boolean, onVokau = false): TableState => ({
  ...initialTableState,
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission:
      i === 0
        ? { id: 'm0', card: row('Moab IV Avert Danger'), face: 'up' as const, ...(placed ? { placedOn: [event()] } : {}) }
        : i === 1
          ? { id: 'm1', card: row('Vokau Belt Investigate Derelict'), face: 'up' as const, ...(onVokau ? { placedOn: [event()] } : {}) }
          : null,
    ships: [],
    awayTeam: [],
    underMission: [],
  })),
});
const ship: CardInstance = {
  id: 's0',
  card: { type: 'ship', name: 'invented ship', originalName: 'Invented Ship', range: '8' },
  face: 'up',
};

describe('Spatial Reconfiguration (#2571)', () => {
  it('quotes its clause', () => {
    expect(cardDefinitionOf(TITLE)?.abilities.some((a) => a.clause === CLAUSE)).toBe(true);
    expect(String(row(TITLE).gametext)).toContain(CLAUSE.toLowerCase());
  });

  it("gives the mission it is on the Region, in the view's Regions and the cost facts", () => {
    expect(tableViewOf(table(true)).missions[0].regions).toEqual(['delphic expanse']);
    expect(costFactsOf(table(true)).missions?.find((m) => m.name?.startsWith('Moab IV'))?.regions).toEqual(['delphic expanse']);
    // The printed card is unchanged.
    expect(String(table(true).missions[0].mission?.card?.keywords ?? '')).not.toMatch(/delphic/i);
  });

  it('takes the Region off again when the event is not on the mission', () => {
    expect(tableViewOf(table(false)).missions[0].regions).toEqual([]);
    expect(costFactsOf(table(false)).missions?.find((m) => m.name?.startsWith('Moab IV'))?.regions).toEqual([]);
  });

  it('makes a move to a printed Delphic Expanse mission 2 span shorter', () => {
    const without = moveSpanTotal(table(false).missions, 0, 1, ship);
    expect(moveSpanTotal(table(true).missions, 0, 1, ship)).toBe(Math.max(0, without - REGION_SPAN));
  });

  it('lists a Region the mission has printed once', () => {
    expect(tableViewOf(table(false, true)).missions[1].regions).toEqual(['delphic expanse']);
  });

  it('refuses a Region row with a condition', () => {
    const r = {
      title: 'Invented Event',
      source: 'missionCard',
      target: 'itsMission',
      scope: 'while',
      changes: { regions: ['Delphic Expanse'] },
      condition: { text: 'while', holds: () => true },
    } as unknown as ModifierRow;
    expect(() => rowsByTitle([r])).toThrow(/Region with a condition/);
  });
});
