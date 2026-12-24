// Issue #2954 (7c-1 of #2766): an attempt's start, "When . . . begins a mission attempt" (Rulebook v4, Glossary ›
// attempting missions, p. 16, step 1.b), that changes the attempted mission's requirements or the attributes and skills
// of the attempting personnel until the end of the attempt (`Attempt.timed`). The two cards are their real rows of the
// card data; every other card is invented.
import { coverChoiceOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { requirementAttributesReductionOf } from '../../../lib/modifiers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const CHAKOTAY = 'Chakotay Steadfast Commander';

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
const person = (id: string, extra: Record<string, unknown> = {}): CardInstance =>
  card(id, 'personnel', {
    integrity: '5',
    cunning: '5',
    strength: '5',
    skills: 'Physics',
    affiliation: 'Federation',
    species: 'Human',
    ...extra,
  });
const real = (title: string, id: string): CardInstance => {
  const found = cardData.find((r) => r.originalName === title);
  if (!found) throw new Error(`no row ${title}`);
  return { id, card: { ...found, count: 1 } as CardInstance['card'], face: 'up' };
};
const mission = (id: string, extra: Record<string, unknown> = {}) =>
  card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: '30', affiliation: '', skills: 'Physics', keywords: '', ...extra });
const space = (id: string, extra: Record<string, unknown> = {}) => mission(id, { missiontype: 's', ...extra });

function soloTable(slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...extra,
  };
}

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offerOf = (game: GameState, name: string): TriggerOffer | undefined =>
  pendingTriggersOf(game).find((o) => o.name === name && o.row.event.kind === 'attemptStarted');
const ended = (game: GameState): TableState => tableReducer(game.table, { type: 'endAttempt' });
const reductionAt = (table: TableState, i: number): number => {
  const view = tableViewOf(table);
  return requirementAttributesReductionOf(view, view.missions[i]);
};

describe('Chakotay Steadfast Commander (#2954)', () => {
  // "When you begin a mission attempt involving this personnel, if you do not command a planet mission, reduce all
  // attribute requirements of that mission by 2 for each of your completed space missions until the end of that mission
  // attempt."
  const attempted = space('m0', { skills: 'Physics, Cunning>30' });
  /** A crewed ship's attempt at the space mission of slot 0, with `others` in the other slots. */
  function started(crew: CardInstance[], others: Partial<MissionSlot>[]): GameState {
    const ship = { ...card('s1', 'ship', { range: '8', weapons: '5', shields: '5' }), crew };
    const game = initialGameState(soloTable([{ mission: attempted, ships: [ship] }, ...others]));
    return dispatch(game, { type: 'startAttempt', missionIndex: 0, shipId: 's1', personnel: crew.length, subtract: 0 });
  }
  const completedSpace = (id: string): Partial<MissionSlot> => ({ mission: space(id), completed: true });
  const hq = { mission: mission('hq', { missiontype: 'h' }) };

  it('is mandatory, and reduces each attribute requirement of the attempted mission by 2 per completed space mission', () => {
    const game = started([real(CHAKOTAY, 'c'), person('p1')], [completedSpace('m1'), completedSpace('m2'), hq]);
    const offer = offerOf(game, CHAKOTAY)!;
    expect(offer.row.may).toBe(false);
    const used = dispatch(game, { type: 'useTrigger', target: offer.target });
    expect(used.table.attempt!.timed).toEqual([
      expect.objectContaining({ targetId: 'm0', sourceId: 'c', requirement: { reduceAttributes: -4 } }),
    ]);
    expect(reductionAt(used.table, 0)).toBe(4);
    // The cover step and the bot's search read the reduced number after the `>`.
    expect(coverChoiceOf(used.table, 0)!.branches[0].attrs[1]).toBe(26);
    expect(gameLogText(used.log)).toMatch(/reduced each attribute requirement of m0 by 4/);
    // The end of the attempt clears it.
    expect(reductionAt(ended(used), 0)).toBe(0);
  });

  it('reduces nothing with no completed space mission', () => {
    const game = started([real(CHAKOTAY, 'c')], [{ mission: space('m1') }, hq]);
    const used = dispatch(game, { type: 'useTrigger', target: offerOf(game, CHAKOTAY)!.target });
    expect(used.table.attempt!.timed ?? []).toEqual([]);
    expect(reductionAt(used.table, 0)).toBe(0);
  });

  it('is not offered while the player commands a planet mission, or when he is not in the attempt', () => {
    expect(offerOf(started([real(CHAKOTAY, 'c')], [completedSpace('m1'), { mission: mission('p1') }]), CHAKOTAY)).toBeUndefined();
    expect(offerOf(started([person('p1')], [completedSpace('m1')]), CHAKOTAY)).toBeUndefined();
  });
});
