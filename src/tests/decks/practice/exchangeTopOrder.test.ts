import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry, isPlayEffectRecord } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { orderModelsOf } from '../../../lib/orderModels';

// Issue #2023: the step "exchange a hand card with the top of the deck", Seven of Nine Efficient Analyst's second
// order. The cards of the hand and the deck are invented; only Seven's title is real, the key of the registry.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const deckCard = (id: string) => card(id, { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost: '1' }, { face: 'down' });
const SEVEN = card('seven', {
  type: 'personnel',
  name: 'seven of nine efficient analyst',
  originalName: 'Seven of Nine Efficient Analyst',
  cost: '2',
  affiliation: 'federation',
});
const ship = (crew: CardInstance[]) => ({
  ...card('voyager', { type: 'ship', name: 'u.s.s. invented', originalName: 'U.S.S. Invented', cost: '3' }),
  crew,
});

function table(hand: CardInstance[], deck: number): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand,
    drawDeck: Array.from({ length: deck }, (_, i) => deckCard(`d${i + 1}`)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 's' }),
      ships: i === 0 ? [ship([SEVEN])] : [],
      awayTeam: [],
      underMission: [],
    })),
  };
}
const HAND = [deckCard('h1'), deckCard('h2')];

const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

describe('the order (#2023): Seven of Nine Efficient Analyst, the second', () => {
  it('has a row at index 1 with no cost and the exchange alone', () => {
    const models = orderModelsOf('Seven of Nine Efficient Analyst *A');
    expect(models.map((m) => m.index)).toEqual([0, 1]);
    expect(models[1].text).toBe('Exchange a card in hand with the top card of your deck.');
    expect(models[1].steps).toEqual([
      { kind: 'exchange', original: { place: { kind: 'hand' }, pick: 'player' }, replacement: { place: { kind: 'drawDeckTop' } } },
    ]);
  });
});

describe('the step "exchange a hand card with the top of the deck" (#2023)', () => {
  const start = initialGameState(table(HAND, 3));
  const used = dispatch(start, { type: 'useOrder', id: 'seven', order: 1 });

  it('is offered and waits for the pick', () => {
    expect(
      availableOrdersOf(start)
        .filter((o) => o.instance.id === 'seven')
        .map((o) => o.model.index),
    ).toEqual([0, 1]);
    expect(pendingOrderOf(used)?.stage.lead).toMatchObject({ kind: 'exchange', replacement: { place: { kind: 'drawDeckTop' } } });
  });

  it('puts the picked card on top and the old top card in hand, in one entry and one undo', () => {
    const done = dispatch(used, { type: 'effectStep', handId: 'h2' });
    expect(ids(done.table.drawDeck)).toEqual(['h2', 'd2', 'd3']);
    expect(ids(done.table.hand)).toEqual(['h1', 'd1']);
    expect(done.log).toHaveLength(1);
    expect(lastText(done)).toBe(
      "Used Seven of Nine Efficient Analyst's order: put Card h2 on top of the draw deck and took the top card into hand",
    );
    expect(pendingOrderOf(done)).toBeNull();
    const undone = dispatch(done, { type: 'undo' });
    expect(undone.table).toBe(start.table);
    expect(undone.log).toEqual([]);
  });

  it('refuses a card that is not in hand, and no pick', () => {
    expect(dispatch(used, { type: 'effectStep', handId: 'd1' })).toBe(used);
    expect(dispatch(used, { type: 'effectStep' })).toBe(used);
  });

  it('with an empty draw deck or an empty hand, is still offered and completes with no effect', () => {
    for (const t of [table(HAND, 0), table([], 3)]) {
      const game = initialGameState(t);
      expect(availableOrdersOf(game).some((o) => o.instance.id === 'seven' && o.model.index === 1)).toBe(true);
      const paid = dispatch(game, { type: 'useOrder', id: 'seven', order: 1 });
      expect(dispatch(paid, { type: 'effectStep', handId: 'h1' })).toBe(paid);
      const done = dispatch(paid, { type: 'effectStep' });
      expect(pendingOrderOf(done)).toBeNull();
      expect(done.table.hand).toEqual(t.hand);
      expect(done.table.drawDeck).toEqual(t.drawDeck);
      expect(lastText(done)).toBe("Used Seven of Nine Efficient Analyst's order: exchanged no card");
    }
  });

  it('restores its record from a saved log, and drops a malformed one', () => {
    const done = dispatch(used, { type: 'effectStep', handId: 'h1' });
    const saved = JSON.parse(JSON.stringify(done.log[0]));
    expect(isRecordEntry(saved)).toBe(true);
    expect(isPlayEffectRecord(saved.effect)).toBe(true);
    expect(logEntryText(saved)).toBe(lastText(done));
    expect(isPlayEffectRecord({ steps: [{ step: 'exchangeTop' }] })).toBe(true);
    for (const bad of [
      { step: 'exchangeTop', card: 3 },
      { step: 'exchangeTop', card: '' },
    ])
      expect(isPlayEffectRecord({ steps: [bad] })).toBe(false);
  });
});
