// Issue #2356 (7a4 of #2297): the verb shuffle. Rulebook v4, Setting Up the Game (p. 6): "Shuffle your dilemma pile and
// place it off to your left. Shuffle your deck and place it off to your right." The kind stays; with `withHand` the
// hand joins the draw deck through the move primitive, the order is still the one the action carries (rolled by
// `withShuffleOrders`), the record keeps the shape the kind wrote, so a saved game reads the same, and each shuffle
// emits `shuffled`, with the pile and whether the hand joined. The cards are invented.
import type { PendingOrder } from '../../../app/decks/practice/game/pending';
import { isPlayEffectRecord, type EffectStepRecord, type RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { recordStepName, runStage } from '../../../app/decks/practice/game/runStage';
import { runShuffle } from '../../../app/decks/practice/game/instructions/shuffle';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { shuffledEventsOf } from '../../../app/decks/practice/game/events/cardVerbs';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import {
  draw,
  isAutomaticInstruction,
  mayShuffleHandIntoDeckUnless,
  shuffle,
  shuffleDilemmaPile,
  shuffleHandIntoDeck,
  stagesOf,
  type Instruction,
} from '../../../lib/effectSteps';
import { STEP_OF_EVENT } from '../../../lib/triggers/model';
import { TIMING_EVENTS } from '../../../lib/cards';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string): CardInstance => ({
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
  } as CardInstance['card'],
  face: 'up',
});
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

// The hand holds the event h1 and the equipment h2; the draw deck d0 to d2; the dilemma pile p0 and p1.
const table = (hand: CardInstance[] = [card('h1', 'event'), card('h2', 'equipment')]): TableState => ({
  ...initialTableState,
  hand,
  drawDeck: ['d0', 'd1', 'd2'].map((id) => ({ ...card(id, 'event'), face: 'down' as const })),
  dilemmaPile: ['p0', 'p1'].map((id) => ({ ...card(id, 'dilemma'), face: 'down' as const })),
});

const orderUsed = (...steps: EffectStepRecord[]): RecordEntry => ({
  kind: 'orderUsed',
  turn: 1,
  id: 'src',
  card: 'src',
  order: 0,
  effect: { steps },
});
const order = (steps: Instruction[], i = 0) => ({
  kind: 'order' as const,
  pending: { id: 'src' } as PendingOrder,
  stage: stagesOf(steps)[i],
});
const drawDeckEvent = (withHand: boolean) => ({ kind: 'shuffled', pile: 'drawDeck', withHand, step: 'cards.shuffled' });

describe('the verb shuffle (#2356)', () => {
  it('keeps the kind, its builders and its record name, and has a step of its own', () => {
    expect(shuffle()).toEqual({ kind: 'shuffle' });
    expect(shuffleHandIntoDeck()).toEqual({ kind: 'shuffle', withHand: true });
    expect(shuffleDilemmaPile()).toEqual({ kind: 'shuffle', pile: 'dilemmaPile' });
    expect(isAutomaticInstruction(shuffleHandIntoDeck())).toBe(true);
    expect(isAutomaticInstruction(mayShuffleHandIntoDeckUnless('interrupt'))).toBe(false);
    expect(recordStepName(shuffle())).toBe('shuffle');
    expect(STEP_OF_EVENT.shuffled).toBe('cards.shuffled');
    expect(TIMING_EVENTS).toContain('cards.shuffled');
  });

  it('moves the hand into the draw deck through the move primitive, then shuffles in the order the action carries', () => {
    const ran = runShuffle(table(), shuffleHandIntoDeck(), ['h2', 'd1', 'h1', 'd0', 'd2'])!;
    expect(ran.table.hand).toEqual([]);
    expect(ids(ran.table.drawDeck)).toEqual(['h2', 'd1', 'h1', 'd0', 'd2']);
    // The draw deck's face, as the move primitive lands a card there.
    expect(ran.table.drawDeck.every((c) => c.face === 'down')).toBe(true);
    expect(ran.hand).toBe(2);
    // With no order the hand joins at the bottom, as the kind joined it.
    expect(ids(runShuffle(table(), shuffleHandIntoDeck(), undefined)!.table.drawDeck)).toEqual(['d0', 'd1', 'd2', 'h1', 'h2']);
    // The dilemma pile, and the draw deck alone, leave the hand where it is.
    const pile = runShuffle(table(), shuffleDilemmaPile(), ['p1', 'p0'])!;
    expect(ids(pile.table.dilemmaPile)).toEqual(['p1', 'p0']);
    expect(ids(pile.table.hand)).toEqual(['h1', 'h2']);
    expect(pile.hand).toBeUndefined();
  });

  it('reads its event from each record shape the kind wrote', () => {
    expect(shuffledEventsOf({ steps: [{ step: 'shuffle', hand: 2 } as EffectStepRecord] })).toEqual([
      { kind: 'shuffled', pile: 'drawDeck', withHand: true },
    ]);
    expect(gameEventsOf(orderUsed({ step: 'shuffle', hand: 0 } as EffectStepRecord), table())).toEqual([drawDeckEvent(true)]);
    expect(gameEventsOf(orderUsed({ step: 'shuffle', shuffled: true } as EffectStepRecord), table())).toEqual([drawDeckEvent(false)]);
    expect(gameEventsOf(orderUsed({ step: 'shuffle', dilemmaPileShuffled: true } as EffectStepRecord), table())).toEqual([
      { kind: 'shuffled', pile: 'dilemmaPile', withHand: false, step: 'cards.shuffled' },
    ]);
    // A draw after the shuffle of its stage (`shuffled` on the draw's record).
    expect(gameEventsOf(orderUsed({ step: 'draw', count: 1, shuffled: true } as EffectStepRecord), table())).toContainEqual(
      drawDeckEvent(false),
    );
    // A download with no shuffle in its stage says so; a skipped stage shuffled nothing.
    expect(shuffledEventsOf({ steps: [{ step: 'download', cards: [], shuffled: false } as EffectStepRecord] })).toEqual([]);
    expect(shuffledEventsOf({ steps: [{ step: 'shuffle', skipped: true } as EffectStepRecord] })).toEqual([]);
    expect(shuffledEventsOf({ steps: [{ step: 'draw', count: 1 } as EffectStepRecord] })).toEqual([]);
  });

  it('replays a saved stage of the old shape to the same table, log line and the new event', () => {
    // A save from `main` holds the action `{ order }` of a `shuffle` stage with the hand, the draw after it in the same
    // stage, and the record `shuffle` with `hand`, the count.
    const ran = runStage(initialGameState(table()), order([shuffleHandIntoDeck(), draw(2)]), { order: ['h2', 'd1', 'h1', 'd0', 'd2'] })!;
    expect(ids(ran.table.hand)).toEqual(['h2', 'd1']);
    expect(ids(ran.table.drawDeck)).toEqual(['h1', 'd0', 'd2']);
    expect(ran.record).toEqual({ step: 'shuffle', hand: 2, drew: 2 });
    const old = { step: 'shuffle', hand: 2, drew: 2 } as EffectStepRecord;
    expect(isPlayEffectRecord({ steps: [old] })).toBe(true);
    expect(logEntryText(orderUsed(old))).toContain('shuffled 2 cards of the hand into the draw deck');
    expect(gameEventsOf(orderUsed(old), ran.table)).toContainEqual(drawDeckEvent(true));
  });

  it('refuses a "may" shuffle while the hand holds a card of the type, and leaves the table unchanged', () => {
    const t = table();
    const step = mayShuffleHandIntoDeckUnless('interrupt');
    const held = table([card('h1', 'event'), card('i1', 'interrupt')]);
    expect(runShuffle(held, step, undefined)).toBeNull();
    expect(runStage(initialGameState(held), order([step, draw(7)]), {})).toBeNull();
    expect(ids(held.hand)).toEqual(['h1', 'i1']);
    // With no such card it runs.
    expect(ids(runShuffle(t, step, undefined)!.table.drawDeck)).toHaveLength(5);
  });
});
