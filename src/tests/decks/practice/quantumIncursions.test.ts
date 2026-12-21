// Issue #2569 (part 2 of #2479): Quantum Incursions, an event of the core. "At the start of each of your turns, if you
// command an [AU] personnel, you may choose any number of cards in your hand and set them aside face down. Draw an equal
// number of cards, then put the cards you set aside on top of your deck in any order." "When your turn begins, you may
// complete any actions that happen "at the start of each of your turns."" (Rulebook v4, Turn Sequence, p. 8). The event
// and the personnel are real rows of the card data; the hand and the deck are invented.
import { CardInstance, initialTableState, MISSION_SLOTS, TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TITLE = 'Quantum Incursions';
const CLAUSE =
  'At the start of each of your turns, if you command an [AU] personnel, you may choose any number of cards in your hand and set them aside face down. Draw an equal number of cards, then put the cards you set aside on top of your deck in any order.';
const row = (name: string) => {
  const found = cardData.find((c) => c.originalName === name);
  if (!found) throw new Error(`no card ${name}`);
  return found;
};
const filler = (id: string): CardInstance => ({
  id,
  card: { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost: '1' },
  face: 'down',
});
// Turn 2 at the discard segment: the event in the core, `crew` at the mission, a hand of four and a deck of five.
const table = (crew: string[]): TableState => ({
  ...initialTableState,
  segment: 'discard',
  turn: 2,
  core: [{ id: 'e1', card: row(TITLE), face: 'up' }],
  hand: ['h0', 'h1', 'h2', 'h3'].map(filler),
  drawDeck: ['d0', 'd1', 'd2', 'd3', 'd4'].map(filler),
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? { id: 'm0', card: row('Earth Cradle of the Federation'), face: 'up' as const } : null,
    ships: [],
    awayTeam: i === 0 ? crew.map((name, j): CardInstance => ({ id: `p${j}`, card: row(name), face: 'up' })) : [],
    underMission: [],
  })),
});
const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
// The start of turn 3: the end of turn 2 discards down to the hand limit, which four cards do not reach.
const nextTurn = (t: TableState): GameState => {
  const next = dispatch(initialGameState(t), { type: 'advanceSegment' });
  expect(next.table.turn).toBe(3);
  return next;
};
const offers = (game: GameState): TriggerOffer[] => pendingTriggersOf(game).filter((o) => o.target.source === 'e1');
const take = (game: GameState): GameState => {
  const [offer] = offers(game);
  if (!offer) throw new Error('no offer');
  return dispatch(game, { type: 'useTrigger', target: offer.target });
};
const ids = (cards: CardInstance[]): string[] => cards.map((c) => c.id);
const AU = 'Worf First Officer';

describe(`${TITLE} (#2569)`, () => {
  it('quotes its clause, a "may" row at the start of the turn', () => {
    const abilities = cardDefinitionOf(TITLE)!.abilities;
    expect(abilities.map((a) => a.clause)).toEqual([CLAUSE]);
    expect(abilities[0].opens).toEqual({ turn: 'start' });
    expect(row(TITLE).gametext).toContain(CLAUSE.toLowerCase());
  });

  it('is not offered with no [AU] personnel', () => {
    expect(offers(nextTurn(table(['Jean-Luc Picard Vintner'])))).toEqual([]);
  });

  it('sets two cards aside, draws two, and puts the two on top in the chosen order; an undo takes it back', () => {
    const taken = take(nextTurn(table([AU])));
    expect(pendingTriggerOf(taken)!.stage.lead).toMatchObject({ kind: 'draw', count: { kind: 'setAsideFromHand' } });
    // A card not in the hand is refused.
    expect(dispatch(taken, { type: 'effectStep', ids: ['d0'] })).toBe(taken);
    const done = dispatch(taken, { type: 'effectStep', ids: ['h2', 'h0'] });
    expect(ids(done.table.hand).sort()).toEqual(['d0', 'd1', 'h1', 'h3']);
    expect(ids(done.table.drawDeck)).toEqual(['h2', 'h0', 'd2', 'd3', 'd4']);
    expect(pendingTriggerOf(done)).toBeNull();
    expect(logEntryText(done.log[done.log.length - 1])).toContain(
      'set aside 2 cards, drew 2 cards, put the cards set aside on top of the draw deck',
    );
    const undone = dispatch(done, { type: 'undo' });
    expect(ids(undone.table.hand)).toEqual(['h0', 'h1', 'h2', 'h3']);
    expect(ids(undone.table.drawDeck)).toEqual(['d0', 'd1', 'd2', 'd3', 'd4']);
  });

  it('with no card set aside, draws none and moves nothing', () => {
    const done = dispatch(take(nextTurn(table([AU]))), { type: 'effectStep', ids: [] });
    expect(ids(done.table.hand)).toEqual(['h0', 'h1', 'h2', 'h3']);
    expect(ids(done.table.drawDeck)).toEqual(['d0', 'd1', 'd2', 'd3', 'd4']);
    expect(logEntryText(done.log[done.log.length - 1])).toContain('set aside no card');
  });
});
