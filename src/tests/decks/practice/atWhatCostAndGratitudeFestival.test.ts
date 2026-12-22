import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { resolveStageOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { resolveModelOf } from '../../../lib/resolveModels';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2543 (part 1 of #2470): the resolve of two events.
// - At What Cost?: "Lose 5 points to spend 7 additional counters this turn. Destroy this event." The cost is modelled
//   already; the destroy is new, and the points stay by hand.
// - Bajoran Gratitude Festival: "To play this event, you must command three [Baj] personnel. Remove up to four cards
//   in your discard pile from the game, then draw an equal number of cards. Destroy this event."
// The events are the published cards; every other card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const bajoran = (id: string) =>
  card(id, {
    type: 'personnel',
    name: `invented vedek ${id}`,
    originalName: `Invented Vedek ${id}`,
    affiliation: 'bajoran',
    icons: '[baj]',
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const plain = (id: string) => card(id, { type: 'equipment', name: `invented ${id}`, originalName: `Invented ${id}` });

const COST_TEXT = 'Lose 5 points to spend 7 additional counters this turn. Destroy this event.';
const FESTIVAL_TEXT =
  'To play this event, you must command three [Baj] personnel. Remove up to four cards in your discard pile from the game, then draw an equal number of cards. Destroy this event.';
const AT_WHAT_COST = card('ev', { type: 'event', name: 'at what cost?', originalName: 'At What Cost?', cost: '0', gametext: COST_TEXT });
const FESTIVAL = card('ev', {
  type: 'event',
  name: 'bajoran gratitude festival',
  originalName: 'Bajoran Gratitude Festival',
  cost: '1',
  gametext: FESTIVAL_TEXT,
});
const HQ = card('hq', { type: 'mission', name: 'invented shrine', originalName: 'Invented Shrine', missiontype: 'h' });

function table(opts: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    score: 10,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? HQ : null,
      ships: [],
      awayTeam: i === 0 ? [bajoran('b1'), bajoran('b2'), bajoran('b3')] : [],
      underMission: [],
    })),
    ...opts,
  } as TableState;
}

const step = (game: GameState, action: GameAction) => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const resolving = (t: TableState) => step(initialGameState(t), { type: 'move', id: 'ev', to: 'resolving' });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const removed = (t: TableState) => t.discard.filter((c) => c.removedFromGame).map((c) => c.id);
const texts = (game: GameState) => game.log.map(logEntryText).join('\n');

describe('At What Cost? (#2543)', () => {
  it('destroys itself: one confirm, then the event is in the discard pile and the score is as it was', () => {
    expect(resolveModelOf('At What Cost?')?.steps).toEqual([{ kind: 'destroy', of: { kind: 'thisCard' } }]);
    const start = resolving(table({ hand: [AT_WHAT_COST] }));
    expect(resolveStageOf(start)?.lead.kind).toBe('destroy');
    const done = step(start, { type: 'effectStep' });
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard)).toEqual(['ev']);
    expect(removed(done.table)).toEqual([]);
    expect(done.table.score).toBe(10);
  });
});

describe('Bajoran Gratitude Festival (#2543)', () => {
  const discard = () => ['d1', 'd2', 'd3', 'd4', 'd5'].map(plain);
  const deck = () => ['k1', 'k2', 'k3', 'k4', 'k5'].map((id) => plain(id));

  it('removes the picked cards of the discard pile from the game, then draws as many', () => {
    expect(resolveModelOf('Bajoran Gratitude Festival')?.steps.map((s) => s.kind)).toEqual(['removeFromGame', 'draw']);
    const start = resolving(table({ hand: [FESTIVAL], discard: discard(), drawDeck: deck() }));
    expect(resolveStageOf(start)?.lead.kind).toBe('removeFromGame');
    const done = step(start, { type: 'effectStep', ids: ['d2', 'd4', 'd5'] });
    expect(removed(done.table)).toEqual(['d2', 'd4', 'd5']);
    expect(ids(done.table.hand)).toEqual(['k1', 'k2', 'k3']);
    expect(ids(done.table.drawDeck)).toEqual(['k4', 'k5']);
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard)).toContain('ev');
    expect(removed(done.table)).not.toContain('ev');
    expect(texts(done)).toContain(
      'Removed Invented d2, Invented d4 and Invented d5 of the discard pile from the game, drew 3 cards, and Bajoran Gratitude Festival went to the discard pile',
    );
  });

  it('removes up to four, never a card twice or a card outside the discard pile, and a pick of none draws none', () => {
    const start = resolving(table({ hand: [FESTIVAL], discard: discard(), drawDeck: deck() }));
    expect(step(start, { type: 'effectStep', ids: ['d1', 'd2', 'd3', 'd4', 'd5'] })).toBe(start);
    expect(step(start, { type: 'effectStep', ids: ['d1', 'd1'] })).toBe(start);
    expect(step(start, { type: 'effectStep', ids: ['k1'] })).toBe(start);
    const none = step(start, { type: 'effectStep', ids: [] });
    expect(removed(none.table)).toEqual([]);
    expect(ids(none.table.hand)).toEqual([]);
    expect(ids(none.table.drawDeck)).toEqual(ids(deck()));
    expect(none.table.resolving).toEqual([]);
    expect(texts(none)).toContain(
      'Removed no card of the discard pile from the game, and Bajoran Gratitude Festival went to the discard pile',
    );
  });

  it('never offers a card already removed from the game', () => {
    const old = { ...plain('gone'), removedFromGame: true };
    const start = resolving(table({ hand: [FESTIVAL], discard: [old, ...discard()], drawDeck: deck() }));
    expect(step(start, { type: 'effectStep', ids: ['gone'] })).toBe(start);
  });
});
