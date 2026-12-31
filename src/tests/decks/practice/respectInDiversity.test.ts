// Issue #2507 (part A of #2480): Respect in Diversity, "Plays in your core. When you complete a mission, you may unstop
// any number of your stopped [SF] personnel at that mission. They must each be a different species." A core row on the
// completion (Rulebook v4, Glossary › attempting missions, 5.d, p. 16), with the unstop of Krem Unidentified Pirate at
// the event's mission.
//
// Respect in Diversity is a real row of the card data; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingTriggerOf, triggerUnstopCandidatesOf } from '../../../app/decks/practice/game/pending';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { unstopPickFits, type UnstopInstruction } from '../../../lib/effectSteps';
import { cardData } from '../../fixtures/botFixtureTables';
import { practiceFixtureOf } from '../../../app/decks/practice/practiceFixtures';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const RESPECT = 'Respect in Diversity';

const card = (id: string, type: string, extra: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type,
    name: id,
    originalName: id,
    ...extra,
  } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, species: string, affiliation = 'starfleet', skills = ''): CardInstance =>
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills, affiliation, species, icons: '[Stf]' });
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const planet = (id: string, skills: string) => card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: '30', skills });

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);

// A completion at slot 0 by Ann, with Respect in Diversity in the core when `inCore`; then the stopped personnel: two
// Humans and a Vulcan of [SF], a Klingon of no [SF], and a Bolian of [SF] at another mission.
function completed(inCore = true): GameState {
  const team = [
    person('ann', 'Human', 'starfleet', 'Geology'),
    person('h1', 'Human'),
    person('h2', 'Human'),
    person('vul', 'Vulcan'),
    person('kli', 'Klingon', 'klingon'),
  ];
  const slots: Partial<MissionSlot>[] = [
    { mission: planet('rock', 'Geology'), awayTeam: team },
    { mission: planet('far', 'Medical'), awayTeam: [person('bol', 'Bolian')] },
  ];
  const table: TableState = {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    core: inCore ? [real('rid', RESPECT)] : [],
  };
  const done = run(
    initialGameState(table),
    { type: 'startAttempt', missionIndex: 0, personnel: 1, subtract: 0 },
    { type: 'setMissionCompleted', missionIndex: 0, completed: true },
  );
  return { ...done, table: tableReducer(done.table, { type: 'setStopped', ids: ['h1', 'h2', 'vul', 'kli', 'bol'], stopped: true }) };
}
const stoppedIds = (game: GameState) => game.table.missions.flatMap((m) => m.awayTeam.filter((c) => c.stopped).map((c) => c.id)).sort();
function used(): GameState {
  const game = completed();
  const offer = pendingTriggersOf(game).find((o) => o.name === RESPECT)!;
  expect(offer.row.may).toBe(true);
  return dispatch(game, { type: 'useTrigger', target: offer.target });
}

describe('Respect in Diversity (#2507)', () => {
  it('"When you complete a mission, you may unstop … your stopped [SF] personnel at that mission": offers those', () => {
    const game = used();
    const pending = pendingTriggerOf(game)!;
    expect(pending.stage.lead.kind).toBe('unstop');
    const candidates = triggerUnstopCandidatesOf(game, pending, pending.stage.lead as UnstopInstruction).map((c) => c.id);
    // Not the Klingon of no [SF], nor the Bolian at another mission.
    expect(candidates.sort()).toEqual(['h1', 'h2', 'vul']);
  });

  it('"any number of … They must each be a different species.": unstops a Human and the Vulcan', () => {
    const done = dispatch(used(), { type: 'effectStep', ids: ['h1', 'vul'] });
    expect(stoppedIds(done)).toEqual(['bol', 'h2', 'kli']);
    expect(pendingTriggerOf(done)).toBeNull();
  });

  it('"They must each be a different species.": refuses a pick of both Humans', () => {
    const game = used();
    const refused = dispatch(game, { type: 'effectStep', ids: ['h1', 'h2', 'vul'] });
    expect(stoppedIds(refused)).toEqual(stoppedIds(game));
    expect(pendingTriggerOf(refused)).not.toBeNull();
  });

  it("reads each personnel's whole species, and a card with no species shares none", () => {
    const step = { upTo: 0, test: [], differentSpecies: true as const };
    expect(unstopPickFits(step, [{ species: 'Human' }, { species: 'human' }])).toBe(false);
    expect(unstopPickFits(step, [{ species: 'Human' }, { species: 'Human/Vulcan' }])).toBe(true);
    expect(unstopPickFits(step, [{ species: '' }, {}])).toBe(true);
  });

  it('offers nothing when it is not in the core', () => {
    expect(pendingTriggersOf(completed(false)).find((o) => o.name === RESPECT)).toBeUndefined();
  });

  // The visual check of #2510 found `?fixture=completion` dealt neither card: its extras were never returned.
  it('`?fixture=completion` deals Respect in Diversity to the core and Homeward Bound to the end of the hand', () => {
    const extras = practiceFixtureOf('completion')!.extras(cardData)!;
    expect(extras.core.map((r: any) => r.originalName)).toEqual([RESPECT]);
    expect(extras.lateHand.map((r: any) => r.originalName)).toEqual(['Homeward Bound']);
    expect(extras.crew.map((r: any) => r.originalName)).toEqual(['Weyoun Loyal Subject of the Dominion', 'Heyath Yar']);
  });
});
