import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { costPayable, unstopCandidates } from '../../../app/decks/practice/orders';
import { orderModelsOf } from '../../../lib/orderModels';
import { draftOf } from '../../../lib/cardDrafts';
import type { UnstopInstruction } from '../../../lib/effectSteps';

// Issue #2020: the cost "lose N points" and the step "unstop up to N personnel". Invented personnel, under the titles
// of the two orders.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, name: string, keywords: string, stopped = false) =>
  card(
    id,
    { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '2', affiliation: 'bajoran', keywords },
    stopped ? { stopped: true } : {},
  );
const ship = (id: string, crew: CardInstance[]) =>
  ({ ...card(id, { type: 'ship', name: 'invented ship', originalName: 'Invented Ship', cost: '3' }), crew }) as CardInstance;

const FUREL = person('furel', 'Furel Resistance Scout', 'Bajoran Resistance.');
const ALLY = (id: string, stopped = true) => person(id, `Ally ${id}`, 'Bajoran Resistance.', stopped);
const OTHER = person('other', 'Other Person', 'Smuggler.', true);
const ENHANCED = (id: string, stopped = true) => person(id, `Enhanced ${id}`, 'Genetically Enhanced.', stopped);
const EVENT = card('event', {
  type: 'event',
  name: "they're still coming through!",
  originalName: "They're Still Coming Through!",
  cost: '0',
});

function table(score: number, awayTeam: CardInstance[], crew: CardInstance[] = [], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    score,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i < 2 ? card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'p' }) : null,
      ships: i === 1 && crew.length ? [ship('ship', crew)] : [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...extra,
  };
}

const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);
const offered = (game: GameState) => availableOrdersOf(game).map((o) => o.name);
const stoppedIds = (t: TableState) =>
  t.missions
    .flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((s) => s.crew ?? [])])
    .filter((c) => c.stopped)
    .map((c) => c.id);

const furelStep = orderModelsOf('Furel Resistance Scout')[0].steps[0] as UnstopInstruction;
const eventStep = orderModelsOf("They're Still Coming Through!")[0].steps[0] as UnstopInstruction;

describe('the cost "lose 5 points" (#2020): Furel Resistance Scout', () => {
  const awayTeam = [FUREL, ALLY('a1'), ALLY('a2'), ALLY('a3', false), OTHER];

  it('is not offered, and refused, at a score of 0', () => {
    const start = initialGameState(table(0, awayTeam));
    expect(costPayable(start.table, [{ kind: 'score', points: -5 }])).toBe(false);
    expect(offered(start)).toEqual([]);
    expect(dispatch(start, { type: 'useOrder', id: 'furel', order: 0 })).toBe(start);
  });

  it('is paid at a score below 5, which ends at 0, and at a score of 5 or more, which falls by 5', () => {
    const low = dispatch(initialGameState(table(3, awayTeam)), { type: 'useOrder', id: 'furel', order: 0 });
    expect(low.table.score).toBe(0);
    expect(pendingOrderOf(low)?.stage.lead.kind).toBe('unstop');
    expect(dispatch(initialGameState(table(5, awayTeam)), { type: 'useOrder', id: 'furel', order: 0 }).table.score).toBe(0);
    expect(dispatch(initialGameState(table(7, awayTeam)), { type: 'useOrder', id: 'furel', order: 0 }).table.score).toBe(2);
  });

  it('unstops up to two stopped Bajoran Resistance personnel present, in one entry and one undo', () => {
    const start = initialGameState(table(3, awayTeam, [ALLY('far')]));
    const used = dispatch(start, { type: 'useOrder', id: 'furel', order: 0 });
    // Not the unstopped ally, the stopped non-Bajoran Resistance one, nor the one in a crew elsewhere.
    expect(unstopCandidates(used.table, furelStep, 'furel').map((c) => c.id)).toEqual(['a1', 'a2']);
    // A non-candidate, a repeated id, and more than two are refused.
    expect(dispatch(used, { type: 'effectStep', ids: ['other'] })).toBe(used);
    expect(dispatch(used, { type: 'effectStep', ids: ['far'] })).toBe(used);
    expect(dispatch(used, { type: 'effectStep', ids: ['a1', 'a1'] })).toBe(used);
    const three = initialGameState(table(3, [...awayTeam, ALLY('a4')]));
    const usedThree = dispatch(three, { type: 'useOrder', id: 'furel', order: 0 });
    expect(dispatch(usedThree, { type: 'effectStep', ids: ['a1', 'a2', 'a4'] })).toBe(usedThree);
    const done = dispatch(used, { type: 'effectStep', ids: ['a1', 'a2'] });
    expect(stoppedIds(done.table)).toEqual(['other', 'far']);
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.log).toHaveLength(1);
    expect(lastText(done)).toBe("Used Furel Resistance Scout's order: lost 3 points, unstopped Ally a1 and Ally a2");
    // Once each turn.
    expect(offered(done)).toEqual([]);
    const undone = dispatch(done, { type: 'undo' });
    expect(undone.table).toBe(start.table);
    expect(undone.table.score).toBe(3);
    expect(undone.log).toEqual([]);
  });

  it('takes a pick of none', () => {
    const used = dispatch(initialGameState(table(5, awayTeam)), { type: 'useOrder', id: 'furel', order: 0 });
    const done = dispatch(used, { type: 'effectStep', ids: [] });
    expect(lastText(done)).toBe("Used Furel Resistance Scout's order: lost 5 points, unstopped no one");
  });

  it('reads back a restored log the same', () => {
    const used = dispatch(initialGameState(table(7, awayTeam)), { type: 'useOrder', id: 'furel', order: 0 });
    const done = dispatch(used, { type: 'effectStep', ids: ['a2'] });
    const restored = JSON.parse(JSON.stringify(done.log[0]));
    expect(isRecordEntry(restored)).toBe(true);
    expect(logEntryText(restored)).toBe("Used Furel Resistance Scout's order: lost 5 points, unstopped Ally a2");
    // A malformed cost record says nothing of the points.
    expect(logEntryText({ ...restored, cost: { lostPoints: 'five' } })).toBe("Used Furel Resistance Scout's order: unstopped Ally a2");
  });
});

describe("the unstop of any group (#2020): They're Still Coming Through!", () => {
  it('unstops up to four of your stopped Genetically Enhanced personnel, in every group, never the brig', () => {
    const brig = ENHANCED('brig');
    const start = initialGameState(
      table(10, [ENHANCED('e1'), ENHANCED('e2', false), OTHER], [ENHANCED('e3'), ENHANCED('e4'), ENHANCED('e5')], {
        core: [EVENT],
        brig: [brig],
      }),
    );
    expect(offered(start)).toEqual(["They're Still Coming Through!"]);
    const used = dispatch(start, { type: 'useOrder', id: 'event', order: 0 });
    expect(used.table.score).toBe(5);
    expect(unstopCandidates(used.table, eventStep, 'event').map((c) => c.id)).toEqual(['e1', 'e3', 'e4', 'e5']);
    const done = dispatch(used, { type: 'effectStep', ids: ['e1', 'e3', 'e4', 'e5'] });
    expect(stoppedIds(done.table)).toEqual(['other']);
    expect(lastText(done)).toBe(
      "Used They're Still Coming Through!'s order: lost 5 points, unstopped Enhanced e1, Enhanced e3, Enhanced e4 and Enhanced e5",
    );
  });
});

describe('the draft of the cost (#2020)', () => {
  it('reads "Lose N points"', () => {
    expect(draftOf('order', 'Order - Lose 3 points to draw a card.')?.row).toMatchObject({ cost: [{ kind: 'score', points: -3 }] });
  });
});
