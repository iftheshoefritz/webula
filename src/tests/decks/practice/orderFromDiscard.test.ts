import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { discardPileCards } from '../../../app/decks/practice/orders';
import { orderModelOf } from '../../../lib/orderModels';

// Issue #2015: Three of Nine Tactician Drone, "Place this personnel on the bottom of her owner's deck and discard four
// cards from the top of your deck to take up to four cards from your discard pile and shuffle them into your deck." The
// cost is paid first (#2012), so the four cards it discards are candidates of the step. The other cards are invented.

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, name: string) =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation: 'borg',
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const deckCard = (id: string) => card(id, { type: 'event', name: `deck ${id}`, originalName: `Deck ${id}` });
const planet = card('m0', { type: 'mission', name: 'moab iv', originalName: 'Moab IV', missiontype: 'p', quadrant: 'a' });
const deck = (n: number) => Array.from({ length: n }, (_, i) => deckCard(`k${i}`));

function table(over: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand: [deckCard('h1')],
    drawDeck: deck(10),
    discard: [deckCard('d1'), { ...deckCard('gone'), removedFromGame: true }],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? planet : null,
      ships: [],
      awayTeam: i === 0 ? [person('drone', 'Three of Nine Tactician Drone'), person('p1', 'Crewman P1')] : [],
      underMission: [],
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) =>
  actions.reduce((s, a) => gameReducer(s, withShuffleOrders(s.table, a, s.log)), state);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const sorted = (cards: CardInstance[]) => ids(cards).sort();
const useDrone: GameAction = { type: 'useOrder', id: 'drone', order: 0 };
const take = (picked: string[]): GameAction => ({ type: 'effectStep', ids: picked });

describe("Three of Nine Tactician Drone's order (#2015)", () => {
  it('has the row: the cost of two parts, then the take from the discard pile and the shuffle', () => {
    const model = orderModelOf('Three of Nine Tactician Drone', 0);
    expect(model?.cost).toEqual([
      { kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckBottom' } },
      { kind: 'discard', of: { kind: 'drawDeckTop', count: 4 } },
    ]);
    expect(model?.steps.map((s) => s.kind)).toEqual(['place', 'shuffle']);
  });

  it('offers the cards of the discard pile, the four the cost discarded among them, never one removed from the game', () => {
    const used = run(initialGameState(table()), useDrone);
    expect(pendingOrderOf(used)?.stage.steps.map((s) => s.kind)).toEqual(['place', 'shuffle']);
    expect(ids(discardPileCards(used.table))).toEqual(['d1', 'k0', 'k1', 'k2', 'k3']);
  });

  it('takes 4, the deck then holds them, shuffled in, and the order ends', () => {
    const used = run(initialGameState(table()), useDrone);
    const done = run(used, take(['d1', 'k0', 'k2', 'k3']));
    expect(sorted(done.table.discard)).toEqual(['gone', 'k1']);
    expect(sorted(done.table.drawDeck)).toEqual(
      sorted([...used.table.drawDeck, ...used.table.discard.filter((c) => c.id !== 'k1' && c.id !== 'gone')]),
    );
    expect(done.table.drawDeck.filter((c) => ['d1', 'k0', 'k2', 'k3'].includes(c.id)).map((c) => c.face)).toEqual([
      'down',
      'down',
      'down',
      'down',
    ]);
    expect(pendingOrderOf(done)).toBeNull();
  });

  it('shuffles the picked cards in, not onto one end of the deck', () => {
    const used = run(initialGameState(table()), useDrone);
    const action = withShuffleOrders(used.table, take(['d1', 'k0']), used.log);
    expect(action.type === 'effectStep' && [...(action.order ?? [])].sort()).toEqual(
      sorted([...used.table.drawDeck, ...used.table.discard.filter((c) => c.id === 'd1' || c.id === 'k0')]),
    );
    const fixed = gameReducer(used, { type: 'effectStep', ids: ['d1', 'k0'], order: ['k0', ...ids(used.table.drawDeck), 'd1'] });
    expect(ids(fixed.table.drawDeck)).toEqual(['k0', ...ids(used.table.drawDeck), 'd1']);
  });

  it('takes 0: the deck is shuffled and holds the same cards, the discard pile unchanged', () => {
    const used = run(initialGameState(table()), useDrone);
    const done = run(used, take([]));
    expect(ids(done.table.discard)).toEqual(ids(used.table.discard));
    expect(sorted(done.table.drawDeck)).toEqual(sorted(used.table.drawDeck));
    expect(pendingOrderOf(done)).toBeNull();
    expect(logEntryText(done.log[0])).toMatch(
      /from the top of the draw deck, took no card from the discard pile into the draw deck, shuffled the draw deck$/,
    );
  });

  it('refuses more than 4, a card not in the discard pile, one removed from the game, or a repeat, the state unchanged', () => {
    const used = run(initialGameState(table()), useDrone);
    for (const picked of [['d1', 'k0', 'k1', 'k2', 'k3'], ['h1'], ['gone'], ['d1', 'd1']]) expect(run(used, take(picked))).toBe(used);
    expect(run(used, { type: 'effectStep' })).toBe(used);
  });

  it('takes back the cost and the step with one undo, the deck order from before the shuffle back', () => {
    const before = initialGameState(table());
    const done = run(before, useDrone, take(['k0', 'k1']));
    expect(done.log).toHaveLength(1);
    const undone = run(done, { type: 'undo' });
    expect(undone.table).toBe(before.table);
    expect(ids(undone.table.drawDeck)).toEqual(ids(deck(10)));
    expect(undone.log).toEqual([]);
  });

  it('logs the cost and the step, and a restored log validates and reads the same', () => {
    const done = run(initialGameState(table()), useDrone, take(['d1', 'k3']));
    expect(done.log[0]).toMatchObject({
      kind: 'orderUsed',
      effect: { steps: [{ step: 'fromDiscard', cards: ['Deck d1', 'Deck k3'], shuffled: true }] },
    });
    const text =
      "Used Three of Nine Tactician Drone's order: placed Three of Nine Tactician Drone on the bottom of the draw deck, discarded Deck k0, Deck k1, Deck k2 and Deck k3 from the top of the draw deck, took Deck d1 and Deck k3 from the discard pile into the draw deck, shuffled the draw deck";
    expect(logEntryText(done.log[0])).toBe(text);
    const restored = JSON.parse(JSON.stringify(done.log[0]));
    expect(isRecordEntry(restored)).toBe(true);
    expect(logEntryText(restored)).toBe(text);
    // A malformed record is dropped from the text, and does not throw.
    const bad = { ...restored, effect: { steps: [{ step: 'fromDiscard', cards: 2 }] } };
    expect(logEntryText(bad)).toBe(
      "Used Three of Nine Tactician Drone's order: placed Three of Nine Tactician Drone on the bottom of the draw deck, discarded Deck k0, Deck k1, Deck k2 and Deck k3 from the top of the draw deck",
    );
  });
});
