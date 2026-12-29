// Issue #3111: "Ritual. (When you play this event, if you do not command a Ritual, draw a card.)" The Rituals are real
// rows of the card data; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { turnCounters } from '../../../app/decks/practice/game/record/facts';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { cardDisplayName } from '../../../lib/cardCount';
import { draw } from '../../../lib/effectSteps';
import { playModelOf } from '../../../lib/playModels';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const event = (id: string): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, type: 'event', name: id, originalName: id, cost: '1' } as CardInstance['card'],
  face: 'up',
});
const CODE = 'Code of the Ushaan';
const table = (over: Partial<TableState>): TableState => ({
  ...initialTableState,
  segment: 'playAndDraw',
  drawDeck: ['d1', 'd2'].map((id) => ({ ...event(id), face: 'down' as const })),
  missions: Array.from({ length: MISSION_SLOTS }, () => ({ mission: null, ships: [], awayTeam: [], underMission: [] })),
  ...over,
});
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const play = (game: GameState, id: string) => send(game, { type: 'move', id, to: 'core', cost: 1 });
// A move with no charge, as a card's "place" makes it: the page charges a drag from the hand to the core.
const put = (game: GameState, id: string) => gameReducer(game, { type: 'move', id, to: 'core' });
const drawIt = (game: GameState) => send(game, { type: 'effectStep' });
const ids = (cards: readonly CardInstance[]) => cards.map((c) => c.id);

const RITUALS = [...new Set(cardData.filter((r) => r.type === 'event' && /\britual\b/.test(r.keywords)).map((r) => cardDisplayName(r)))];

describe('the draw of the keyword Ritual (#3111)', () => {
  it('holds for every Ritual event of the card data', () => {
    expect(RITUALS).toEqual(expect.arrayContaining([CODE, 'Klingon Tea Ceremony', 'Shadows of the Night']));
    for (const title of RITUALS) expect([title, playModelOf(title)?.steps]).toEqual([title, [draw(1)]]);
  });

  it.each(RITUALS)('%s draws the top card, not counted against itself, nor an event with no Ritual', (title) => {
    const played = play(initialGameState(table({ hand: [real('r1', title)], core: [event('other')] })), 'r1');
    expect(pendingPlayEffectOf(played)?.condition?.status).toBe('met');
    expect(pendingPlayEffectOf(played)?.stage.may).toBe(false);
    const drew = drawIt(played);
    expect(ids(drew.table.hand)).toEqual(['d1']);
    expect(ids(drew.table.core)).toEqual(['other', 'r1']);
    expect(pendingPlayEffectOf(drew)).toBeNull();
    expect(logEntryText(drew.log.at(-1)!)).toMatch(/drew 1 card/);
  });

  it('draws nothing with another Ritual in the core, not even once that Ritual has left', () => {
    const start = initialGameState(table({ hand: [real('r2', 'Klingon Tea Ceremony')], core: [real('r1', CODE)] }));
    const played = play(start, 'r2');
    expect(pendingPlayEffectOf(played)).toBeNull();
    expect(ids(drawIt(played).table.hand)).toEqual([]);
    const left = send(played, { type: 'move', id: 'r1', to: 'discard' });
    expect(ids(left.table.core)).toEqual(['r2']);
    expect(pendingPlayEffectOf(left)).toBeNull();
  });

  it('keeps the draw when a second Ritual comes into the core before it, and an undo takes the play back', () => {
    const played = play(initialGameState(table({ hand: [real('r1', CODE), real('r2', 'Emanations')] })), 'r1');
    const placed = put(played, 'r2');
    expect(pendingPlayEffectOf(placed)?.id).toBe('r1');
    expect(ids(drawIt(placed).table.hand)).toEqual(['d1']);
    const undone = send(played, { type: 'undo' });
    expect(pendingPlayEffectOf(undone)).toBeNull();
    expect(pendingPlayEffectOf(send(undone, { type: 'redo' }))?.id).toBe('r1');
  });

  it('draws nothing when a Ritual is placed in the core, which is no play', () => {
    const placed = put(initialGameState(table({ hand: [real('r1', CODE)] })), 'r1');
    expect(ids(placed.table.core)).toEqual(['r1']);
    expect(pendingPlayEffectOf(placed)).toBeNull();
  });

  it('spends no counter', () => {
    const played = play(initialGameState(table({ hand: [real('r1', CODE)] })), 'r1');
    expect(turnCounters(drawIt(played).log, 1).spent).toBe(1);
  });
});
