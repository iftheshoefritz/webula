// Issue #2964 (9b-1 of #2797): three own gains of an attempting personnel, each with a condition of the attempted mission
// or of the table, read on the bot's `PilePersonnel` that the practice attempt builds. "While this personnel is
// attempting a mission" is the span `attemptingMission` (Rulebook v4, Glossary › attempting missions, p. 16). The cards
// are read from the card data, on `?fixture=bot-drills` (an attempt at Bilana System, a space mission, aboard a crewed
// ship).
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { missionName } from '../../../app/decks/practice/game/record/entryFor';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { cardDefinitionOf } from '../../../lib/cards';
import { BOT_GAINS_CREW } from '../../../lib/practiceDeck';
import { personnelGainsOf, tableConditionHolds } from '../../../lib/dilemmaBot/gains';
import { pileAttemptOf, type PileTableInput } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { attributeOf } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
const dealTable = (crew: string[]): TableState => dealRevealFixtureWithDeck('bot-drills', false, { crew: rowsOf(...crew) }).table;
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const crewOf = (t: TableState) => t.missions[t.attempt!.missionIndex].ships.find((sh) => sh.id === t.attempt!.shipId)!.crew ?? [];
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const clauseOf = (title: string) => cardDefinitionOf(title)!.abilities[0].clause;

// The bot's attempting personnel `name`, as the attempt reads `input`.
const botOf = (input: PileTableInput, t: TableState, name: string, ids = crewOf(t)) => {
  const { attempt, personnelIds } = pileAttemptOf(input);
  return attempt.personnel[personnelIds.indexOf(find(ids, name).id)];
};
const liveInput = (t: TableState) => pileTableInputOf(t, t.attempt!.missionIndex, t.attempt!.shipId, true);

describe('Joe Carey Next In Line (#2964)', () => {
  const JOE = 'Joe Carey Next In Line';
  const base = dealTable([JOE]);
  // The attempted mission with `n` of the bot's dilemmas beneath it.
  const beneath = (n: number): TableState => {
    const dilemmas = base.dilemmaPile.filter((c) => c.card?.type === 'dilemma').slice(0, n);
    expect(dilemmas).toHaveLength(n);
    return {
      ...base,
      missions: base.missions.map((m, i) => (i === base.attempt!.missionIndex ? { ...m, underMission: dilemmas } : m)),
    };
  };
  const attrs = (t: TableState) => botOf(liveInput(t), t, JOE).attrs;
  const printed = (t: TableState) => botOf(liveInput(t), t, JOE).printed.attrs;

  it('quotes its clause, a gain at a mission with three or less dilemmas beneath', () => {
    expect(gametextOf(JOE)).toContain(clauseOf(JOE).toLowerCase());
    expect(personnelGainsOf({ name: JOE })).toEqual([expect.objectContaining({ condition: 'attempting', mission: { maxBeneath: 3 } })]);
  });

  it('is attributes +1 with three dilemmas beneath the mission', () => {
    const t = beneath(3);
    expect(attrs(t)).toEqual(printed(t).map((n) => n + 1));
    expect(attrs(beneath(0))).toEqual(printed(t).map((n) => n + 1));
  });

  it('gains nothing with four dilemmas beneath the mission', () => {
    const t = beneath(4);
    expect(attrs(t)).toEqual(printed(t));
  });

  it('counts only the dilemmas beneath that mission', () => {
    const other = base.missions.findIndex((m, i) => i !== base.attempt!.missionIndex && !!m.mission);
    const dilemmas = base.dilemmaPile.filter((c) => c.card?.type === 'dilemma').slice(0, 4);
    const t = { ...base, missions: base.missions.map((m, i) => (i === other ? { ...m, underMission: dilemmas } : m)) };
    expect(attrs(t)).toEqual(printed(t).map((n) => n + 1));
  });
});

describe('Kasidy Yates Freighter Captain (#2964)', () => {
  const KASIDY = 'Kasidy Yates Freighter Captain';
  const t = dealTable([KASIDY]);
  const kasidy = find(crewOf(t), KASIDY);
  const slot = t.attempt!.missionIndex;
  const ship = t.missions[slot].ships.find((s) => s.id === t.attempt!.shipId)!;
  // A planet attempt at Moab IV (slot 0) by Kasidy alone in the away team, with `ships` at the mission.
  const planet = (ships: TableState['missions'][number]['ships']): TableState => ({
    ...t,
    missions: t.missions.map((m, i) => (i === 0 ? { ...m, awayTeam: [kasidy], ships } : m)),
  });
  const atPlanet = (p: TableState) => botOf(pileTableInputOf(p, 0, undefined, true), p, KASIDY, [kasidy]);

  it('quotes its clause, a gain while a staffed ship of the player is at the mission', () => {
    expect(gametextOf(KASIDY)).toContain(clauseOf(KASIDY).toLowerCase());
    expect(t.missions[0].mission?.card?.missiontype).toBe('p');
  });

  it('is attributes +2 and gains Honor and Navigation aboard the attempting ship at a space mission', () => {
    const p = botOf(liveInput(t), t, KASIDY);
    expect(p.attrs).toEqual(p.printed.attrs.map((n) => n + 2));
    const plain = atPlanet(planet([]));
    expect(p.skills.reduce((a, b) => a + b, 0)).toBe(plain.skills.reduce((a, b) => a + b, 0) + 2);
  });

  it('gains at a planet mission with a crewed ship of the player there', () => {
    const p = atPlanet(planet([ship]));
    expect(p.attrs).toEqual(p.printed.attrs.map((n) => n + 2));
  });

  it('gains nothing at a planet mission with no ship there, or an empty one', () => {
    for (const ships of [[], [{ ...ship, crew: [] }]]) {
      const p = atPlanet(planet(ships));
      expect(p.attrs).toEqual(p.printed.attrs);
    }
  });
});

describe('Maxwell Forrest Starfleet Executive (#2964)', () => {
  const MAXWELL = 'Maxwell Forrest Starfleet Executive';
  const base = dealTable([MAXWELL]);
  const slotOf = (type: string) =>
    base.missions.findIndex((m, i) => i !== base.attempt!.missionIndex && String(m.mission?.card?.missiontype) === type);
  const withFirst = (...slots: number[]): TableState => ({
    ...base,
    missions: base.missions.map((m, i) => (slots.includes(i) ? { ...m, completed: true } : m)),
    attempt: { ...base.attempt!, completions: slots },
  });
  const bot = (t: TableState) => botOf(liveInput(t), t, MAXWELL);

  it('quotes its clause, a gain for the attempt that the table does not show', () => {
    expect(gametextOf(MAXWELL)).toContain(clauseOf(MAXWELL).toLowerCase());
    expect(slotOf('s')).toBeGreaterThanOrEqual(0);
    expect(slotOf('p')).toBeGreaterThanOrEqual(0);
  });

  it('is attributes +1 when the first mission completed was a space mission', () => {
    const p = bot(withFirst(slotOf('s'), slotOf('p')));
    expect(p.attrs).toEqual(p.printed.attrs.map((n) => n + 1));
  });

  it('gains nothing when the first was a planet mission, or with none', () => {
    for (const t of [withFirst(slotOf('p'), slotOf('s')), base]) {
      const p = bot(t);
      expect(p.attrs).toEqual(p.printed.attrs);
    }
  });

  it('reads the first completion of the log, which the start of an attempt keeps', () => {
    const before: TableState = {
      ...base,
      attempt: undefined,
      missions: base.missions.map((m, i) => (i === slotOf('s') ? { ...m, completed: true } : m)),
    };
    const log = [{ kind: 'missionCompleted', mission: missionName(before, slotOf('s')), completed: true } as RecordEntry];
    const start = withShuffleOrders(
      before,
      { type: 'startAttempt', missionIndex: base.attempt!.missionIndex, shipId: base.attempt!.shipId, personnel: 0, subtract: 0 },
      log,
    );
    expect(start).toMatchObject({ completions: [slotOf('s')] });
    const p = botOf(pileTableInputOf(before, base.attempt!.missionIndex, base.attempt!.shipId, true, [slotOf('s')]), base, MAXWELL);
    expect(p.attrs).toEqual(p.printed.attrs.map((n) => n + 1));
  });

  it('does not change the attributes the table shows', () => {
    const g: GameState = initialGameState(withFirst(slotOf('s')));
    const id = find(crewOf(g.table), MAXWELL).id;
    const view = { ...tableReadOf(g.table).view, completions: [slotOf('s')] };
    const card = modifierCardOf(findInstanceAnywhere(g.table, id)!.instance);
    expect(attributeOf(view, card, 'cunning')).toBe(Number(find(crewOf(g.table), MAXWELL).card!.cunning));
    expect(tableConditionHolds({ count: 'firstCompleted', missiontype: 's', min: 1 })).toBe(true);
  });
});

describe('`?fixture=bot-gains` (#2964)', () => {
  it('counts Joe Carey and Kasidy Yates in the attempt with three or less dilemmas beneath and a staffed ship', () => {
    const { table } = dealRevealFixtureWithDeck('bot-gains', false, { crew: rowsOf(...BOT_GAINS_CREW) });
    const input = liveInput(table);
    expect(input.underMission.filter((r) => r?.type === 'dilemma').length).toBeLessThanOrEqual(3);
    const joe = botOf(input, table, 'Joe Carey Next In Line');
    const kasidy = botOf(input, table, 'Kasidy Yates Freighter Captain');
    expect(joe.attrs).toEqual(joe.printed.attrs.map((n) => n + 1));
    expect(kasidy.attrs).toEqual(kasidy.printed.attrs.map((n) => n + 2));
  });
});
