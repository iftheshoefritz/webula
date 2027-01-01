// Issue #2354 (7a2 of #2297, part of #2266): "place three cards from hand on the bottom of your deck" is the verb place,
// the cards of the hand the player picks (`fromHand`) to the bottom of the draw deck (`drawDeckBottom`), on the move
// primitive. Rulebook v4, Glossary › play and place (p. 18): "When you "place" a card somewhere in play … you have not
// "played" that card." The record keeps the shape of the one-card kind `bottomFromHand` it replaced, so a saved game
// reads the same, and the place emits its own event, `placed`. The cards are invented, beside the event's title.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { handPlaceCandidates } from '../../../app/decks/practice/game/placeTo';
import { placeRecordName, runPlace } from '../../../app/decks/practice/game/instructions/place';
import type { EffectStepRecord, RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { initialGameState, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { bottomFromHand, isAutomaticInstruction, placeNeedsNoPick } from '../../../lib/effectSteps';
import { STEP_OF_EVENT } from '../../../lib/triggers/model';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, row: Record<string, unknown> = {}): CardInstance => ({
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
    ...row,
  } as CardInstance['card'],
  face: 'up',
});
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

// The hand holds h1 to h3; the draw deck d0 to d5.
const table = (): TableState => ({
  ...initialTableState,
  hand: ['h1', 'h2', 'h3'].map((id) => card(id, 'equipment')),
  drawDeck: ['d0', 'd1', 'd2', 'd3', 'd4', 'd5'].map((id) => card(id, 'event')),
});

const used = (record: EffectStepRecord): RecordEntry => ({
  kind: 'triggerUsed',
  turn: 1,
  target: { entry: 0, source: 'ev', row: 0, event: { kind: 'played', n: 0 } },
  card: 'ev',
  effect: { steps: [record] },
});
const placedOf = (record: EffectStepRecord, t: TableState) => gameEventsOf(used(record), t).filter((e) => e.kind === 'placed');
const pickOf = (t: TableState, sent: unknown) => ({ ids: sent, candidates: handPlaceCandidates(t, bottomFromHand(2)) });

describe('the verb place of the hand to the bottom of the draw deck (#2354)', () => {
  it('is a row of a selector, waits for the pick, and keeps the record name of the kind it replaced', () => {
    expect(bottomFromHand(3)).toEqual({
      kind: 'place',
      of: { kind: 'fromHand', count: 3, text: 'three cards' },
      to: { kind: 'drawDeckBottom' },
    });
    expect(bottomFromHand(1).of).toEqual({ kind: 'fromHand', count: 1, text: 'a card' });
    expect(placeNeedsNoPick(bottomFromHand(1))).toBe(false);
    expect(isAutomaticInstruction(bottomFromHand(1))).toBe(false);
    expect(placeRecordName(bottomFromHand(3))).toBe('bottom');
    expect(recordStepName(bottomFromHand(3))).toBe('bottom');
    expect(STEP_OF_EVENT.placed).toBe('cards.placed');
  });

  it('places the picked cards on the bottom in pick order, the last at the very bottom, and emits a place event', () => {
    const t = table();
    const ran = runPlace(t, undefined, undefined, bottomFromHand(2), pickOf(t, ['h3', 'h1']))!;
    expect(ids(ran.table.hand)).toEqual(['h2']);
    expect(ids(ran.table.drawDeck)).toEqual(['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'h3', 'h1']);
    expect(ran.record).toEqual({ step: 'bottom', count: 2 });
    expect(placedOf(ran.record, ran.table)).toEqual([
      {
        kind: 'placed',
        cards: [
          { id: 'h3', name: 'h3' },
          { id: 'h1', name: 'h1' },
        ],
        to: 'drawDeckBottom',
        step: 'cards.placed',
      },
    ]);
    expect(gameEventsOf(used(ran.record), ran.table).some((e) => e.kind === 'played')).toBe(false);
    expect(logEntryText(used(ran.record))).toContain('put 2 cards on the bottom of the draw deck');
  });

  it('takes the whole hand when it holds fewer, and an empty hand places none with no event', () => {
    const one = { ...table(), hand: [card('h1', 'equipment')] };
    expect(ids(runPlace(one, undefined, undefined, bottomFromHand(3), pickOf(one, ['h1']))!.table.drawDeck).slice(-1)).toEqual(['h1']);
    const empty = { ...table(), hand: [] };
    const ran = runPlace(empty, undefined, undefined, bottomFromHand(3), pickOf(empty, []))!;
    expect(ran.table).toBe(empty);
    expect(ran.record).toEqual({ step: 'bottom', count: 0 });
    expect(placedOf(ran.record, ran.table)).toEqual([]);
  });

  it('refuses a pick of the wrong count, a repeat, a card not in the hand, or none, and leaves the table unchanged', () => {
    const t = table();
    for (const sent of [['h1'], ['h1', 'h1'], ['h1', 'd0'], ['h1', 'h2', 'h3'], undefined, 'h1']) {
      expect(runPlace(t, undefined, undefined, bottomFromHand(2), pickOf(t, sent))).toBeNull();
    }
    expect(runPlace(t, undefined, undefined, bottomFromHand(2), undefined)).toBeNull();
    expect(ids(t.hand)).toEqual(['h1', 'h2', 'h3']);
  });

  it('reads a record of the old shape with the same line, and gives the new event', () => {
    const t = runPlace(table(), undefined, undefined, bottomFromHand(2), pickOf(table(), ['h2', 'h3']))!.table;
    const saved = { step: 'bottom', count: 2 } as EffectStepRecord;
    expect(logEntryText(used(saved))).toContain('put 2 cards on the bottom of the draw deck');
    expect(placedOf(saved, t)).toEqual([
      {
        kind: 'placed',
        cards: [
          { id: 'h2', name: 'h2' },
          { id: 'h3', name: 'h3' },
        ],
        to: 'drawDeckBottom',
        step: 'cards.placed',
      },
    ]);
  });
});

describe('a saved resolve replays through the game reducer to the same table and record (#2354)', () => {
  const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
    gameReducer(game, withShuffleOrders(game.table, action, game.log));
  const miracle = card('miracle', 'event', { name: 'miracle working', originalName: 'Miracle Working', gametext: 'draw.' });

  it("Miracle Working's place writes the record of the kind it replaced, its log line and the place event", () => {
    const start = initialGameState({ ...table(), hand: [...table().hand, miracle] });
    const resolving = dispatch(start, { type: 'move', id: 'miracle', to: 'resolving' });
    const drew = dispatch(resolving, { type: 'effectStep' });
    expect(ids(drew.table.hand)).toEqual(['h1', 'h2', 'h3', 'd0', 'd1', 'd2', 'd3']);
    const placed = dispatch(drew, { type: 'effectStep', ids: ['d1', 'h2', 'd3'] });
    const entry = placed.log[placed.log.length - 1];
    expect(logEntryText(entry)).toBe('Put 3 cards on the bottom of the draw deck, and Miracle Working went to the discard pile');
    expect(ids(placed.table.drawDeck)).toEqual(['d4', 'd5', 'd1', 'h2', 'd3']);
    expect(ids(placed.table.hand)).toEqual(['h1', 'h3', 'd0', 'd2']);
    expect(gameEventsOf(entry, placed.table).filter((e) => e.kind === 'placed')).toEqual([
      {
        kind: 'placed',
        cards: [
          { id: 'd1', name: 'd1' },
          { id: 'h2', name: 'h2' },
          { id: 'd3', name: 'd3' },
        ],
        to: 'drawDeckBottom',
        step: 'cards.placed',
      },
    ]);
    // A step the verb refuses leaves the game as it was.
    expect(dispatch(drew, { type: 'effectStep', ids: ['d1', 'h2'] })).toBe(drew);
  });
});
