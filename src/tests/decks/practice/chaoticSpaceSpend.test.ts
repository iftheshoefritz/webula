import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { missionSpendOffersOf } from '../../../app/decks/practice/game/effectSteps';
import { actionWarned, GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { turnCounters } from '../../../app/decks/practice/game/record/facts';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { cardSpendOf } from '../../../lib/cardSpends';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #3284: Chaotic Space's "You may spend four counters to remove this card from the game.", a spend of a card placed
// on a ship (`cardSpends.ts`), offered on each copy in the Play and Draw segment while four counters are left.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const named = (id: string, name: string, type: string) => card(id, { type, name: name.toLowerCase(), originalName: name });
const chaotic = (id: string) => named(id, 'Chaotic Space', 'dilemma');
const deckCard = (id: string) => card(id, { type: 'event', name: `card ${id}`, originalName: `Card ${id}` }, { face: 'down' });

function table(ships: CardInstance[], segment: TableState['segment'] = 'playAndDraw'): TableState {
  return {
    ...initialTableState,
    segment,
    drawDeck: Array.from({ length: 8 }, (_, i) => deckCard(`d${i}`)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i < 2 ? named(`m${i}`, `Mission ${i}`, 'mission') : null,
      ships: i === 0 ? ships : [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const ship = (id: string, placedOn: CardInstance[]) => ({ ...named(id, `Invented Ship ${id}`, 'ship'), placedOn });
const act = (state: GameState, action: GameAction, checkRules = true): GameState =>
  gameReducer(state, withShuffleOrders(state.table, action, state.log, checkRules));
const offers = (state: GameState) => missionSpendOffersOf(state.table, state.log).filter((o) => o.placed);
const draws = (state: GameState, n: number): GameState =>
  Array.from({ length: n }).reduce<GameState>((s) => act(s, { type: 'drawCard', from: 'drawDeck', to: 'hand' }), state);

describe("Chaotic Space's spend of four counters (#3284)", () => {
  it('is a spend row of its definition', () => {
    expect(cardSpendOf('Chaotic Space')).toMatchObject({ source: 'placedOnShip', counters: 4 });
  });

  it('is offered in the Play and Draw segment with four counters left, not with three, nor in another segment', () => {
    const start = initialGameState(table([ship('s1', [chaotic('cs')])]));
    expect(offers(start).map((o) => [o.placed?.id, o.spend.counters])).toEqual([['cs', 4]]);
    const three = draws(start, 3);
    expect(turnCounters(three.log, three.table.turn).spent).toBe(3);
    expect(offers(three)).toHaveLength(1);
    expect(offers(draws(three, 1))).toEqual([]);
    expect(offers(initialGameState(table([ship('s1', [chaotic('cs')])], 'orders')))).toEqual([]);
  });

  it('spends four counters and removes the card from the game; one undo brings both back', () => {
    const start = initialGameState(table([ship('s1', [chaotic('cs')])]));
    const spent = act(start, { type: 'missionSpend', slot: 0, card: 'cs' });
    expect(spent.table.missions[0].ships[0].placedOn ?? []).toEqual([]);
    expect(spent.table.discard.map((c) => [c.id, c.removedFromGame])).toEqual([['cs', true]]);
    expect(turnCounters(spent.log, spent.table.turn).spent).toBe(4);
    expect(spent.log).toHaveLength(1);
    expect(isRecordEntry(JSON.parse(JSON.stringify(spent.log[0])))).toBe(true);
    expect(logEntryText(spent.log[0])).toBe(
      'Spent 4 counters on Chaotic Space on Invented Ship s1, and removed Chaotic Space from the game',
    );
    expect(offers(spent)).toEqual([]);
    const undone = act(spent, { type: 'undo' });
    expect(undone.table).toEqual(start.table);
    expect(undone.log).toEqual([]);
    expect(turnCounters(undone.log, undone.table.turn).spent).toBe(0);
  });

  it('refuses a stale dispatch, and the mission slot alone takes no placed spend', () => {
    const start = initialGameState(table([ship('s1', [chaotic('cs')])]));
    expect(act(start, { type: 'missionSpend', slot: 0 })).toBe(start);
    expect(act(start, { type: 'missionSpend', slot: 0, card: 'nope' })).toBe(start);
  });

  it('after it, a move of the ship to another mission gives no warning from the card', () => {
    const start = initialGameState(table([ship('s1', [chaotic('cs')])]));
    const spent = act(start, { type: 'missionSpend', slot: 0, card: 'cs' });
    const orders = { ...spent, table: { ...spent.table, segment: 'orders' as const } };
    const move: GameAction = { type: 'move', id: 's1', to: { zone: 'shipRow', missionIndex: 1 } };
    expect(actionWarned(withShuffleOrders(start.table, move, [], true))).toBe(true);
    expect(actionWarned(withShuffleOrders(orders.table, move, orders.log, true))).toBe(false);
  });

  it('offers a spend for each copy, and each removes only its own', () => {
    const start = initialGameState(table([ship('s1', [chaotic('cs1')]), ship('s2', [chaotic('cs2')])]));
    expect(offers(start).map((o) => [o.placed?.id, o.placed?.ship])).toEqual([
      ['cs1', 'Invented Ship s1'],
      ['cs2', 'Invented Ship s2'],
    ]);
    const spent = act(start, { type: 'missionSpend', slot: 0, card: 'cs2' });
    expect(spent.table.missions[0].ships.map((s) => (s.placedOn ?? []).map((c) => c.id))).toEqual([['cs1'], []]);
    // Three counters left: the other copy is offered no more.
    expect(offers(spent)).toEqual([]);
  });
});
