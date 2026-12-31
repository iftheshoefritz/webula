// Issue #2353 (7a1 of #2297): the one-card kind `discardFromHand` became the verb discard with the selector of the
// hand's pick, `fromHand`, which the cost steps share (#2340). Rulebook v4, Play and Draw Cards › Important Game Terms
// (p. 9): "Discard means that the card comes from a player's hand or deck." The verb moves the cards through the move
// primitive to the discard pile (`toDiscardPile`), records the shape the kind wrote, so a saved game reads the same, and
// emits `discarded` from the `hand`, naming the cards: Glossary › discarding (p. 17), "cards are discarded one at a time
// so all players can see what is being discarded". The cards are invented.
import type { PendingOrder } from '../../../app/decks/practice/game/pending';
import { isPlayEffectRecord, type EffectStepRecord, type RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { recordStepName, runStage } from '../../../app/decks/practice/game/runStage';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { runDiscardFromHand } from '../../../app/decks/practice/game/instructions/discard';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { discardFromHand, discardFromHandOf, draw, isAutomaticInstruction, stagesOf, type Instruction } from '../../../lib/effectSteps';
import type { HandPick } from '../../../lib/costSteps';
import { STEP_OF_EVENT } from '../../../lib/triggers/model';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, cost = '1'): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost, type, name: id, originalName: id } as CardInstance['card'],
  face: 'up',
});
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const COST_4 = [{ costAtLeast: 4 }];

// The hand holds the cheap event h1, the personnel h2 of cost 5 and the equipment h3; the draw deck d0 and d1.
const table = (): TableState => ({
  ...initialTableState,
  hand: [card('h1', 'event'), card('h2', 'personnel', '5'), card('h3', 'equipment')],
  drawDeck: [card('d0', 'event'), card('d1', 'event')],
});

const orderUsed = (record: EffectStepRecord): RecordEntry => ({
  kind: 'orderUsed',
  turn: 1,
  id: 'src',
  card: 'src',
  order: 0,
  effect: { steps: [record] },
});
const order = (steps: Instruction[]) => ({ kind: 'order' as const, pending: { id: 'src' } as PendingOrder, stage: stagesOf(steps)[0] });

describe('the verb discard on the hand (#2353)', () => {
  it('is the verb discard with the selector of the cost steps, and keeps the record name of the kind it replaced', () => {
    expect(discardFromHand(2)).toEqual({ kind: 'discard', of: { kind: 'fromHand', count: 2 } });
    expect(discardFromHand(1, true, COST_4)).toEqual({ kind: 'discard', of: { kind: 'fromHand', count: 1, test: COST_4 }, may: true });
    // A cost's hand pick is the same selector with the words of its panel.
    const pick: HandPick = { ...discardFromHand(1).of, text: 'a card' };
    expect(discardFromHandOf(discardFromHand(1))).toEqual({ kind: pick.kind, count: pick.count });
    expect(isAutomaticInstruction(discardFromHand(1))).toBe(false);
    expect(stagesOf([discardFromHand(1), draw(2)]).map((s) => [s.lead.kind, s.steps.length])).toEqual([['discard', 2]]);
    expect(stagesOf([discardFromHand(1, true)])[0].may).toBe(true);
    expect(recordStepName(discardFromHand(1))).toBe('discard');
    expect(STEP_OF_EVENT.discarded).toBe('cards.discarded');
  });

  it("discards the player's pick through the move primitive, and emits discarded from the hand with the cards", () => {
    const ran = runDiscardFromHand(table(), discardFromHand(2).of, ['h3', 'h1'], false)!;
    expect(ids(ran.table.hand)).toEqual(['h2']);
    expect(ids(ran.table.discard)).toEqual(expect.arrayContaining(['h1', 'h3']));
    expect(ran.record).toEqual({ step: 'discard', cards: ['h3', 'h1'] });
    expect(gameEventsOf(orderUsed(ran.record), ran.table)).toEqual([
      {
        kind: 'discarded',
        from: 'hand',
        cards: [
          { id: 'h3', name: 'h3' },
          { id: 'h1', name: 'h1' },
        ],
        count: 2,
        step: 'cards.discarded',
      },
    ]);
    expect(logEntryText(orderUsed(ran.record))).toContain('discarded h3 and h1');
  });

  it('takes only the cards that pass the test, and the whole hand when it holds fewer', () => {
    const tested = discardFromHand(1, false, COST_4).of;
    expect(runDiscardFromHand(table(), tested, ['h1'], false)).toBeNull();
    expect(runDiscardFromHand(table(), tested, ['h2'], false)?.record).toEqual({ step: 'discard', cards: ['h2'] });
    expect(ids(runDiscardFromHand(table(), discardFromHand(5).of, ['h1', 'h2', 'h3'], false)!.table.discard)).toHaveLength(3);
  });

  it('refuses a pick that does not fit, and a discard of no card that is a cost, and leaves the table unchanged', () => {
    const t = table();
    for (const pick of [['h1'], ['h1', 'h1'], ['h1', 'd0'], ['gone', 'h1'], []])
      expect(runDiscardFromHand(t, discardFromHand(2).of, pick, false)).toBeNull();
    const empty = { ...t, hand: [] };
    // An empty hand: the discard of "discard a card to draw" is the draw's cost (#1745), and a tested one the rest's (#1904).
    expect(runDiscardFromHand(empty, discardFromHand(1).of, [], true)).toBeNull();
    expect(runDiscardFromHand(empty, discardFromHand(1, false, COST_4).of, [], false)).toBeNull();
    expect(runDiscardFromHand(empty, discardFromHand(1).of, [], false)).toEqual({ table: empty, record: { step: 'discard', cards: [] } });
    // `runStage` refuses the same, and a stage with no pick at all.
    expect(runStage(initialGameState(t), order([discardFromHand(1), draw(2)]), { ids: ['d0'] })).toBeNull();
    expect(runStage(initialGameState(t), order([discardFromHand(1)]), {})).toBeNull();
    expect(gameEventsOf(orderUsed({ step: 'discard', cards: [] }), t)).toEqual([]);
  });

  it('replays a saved stage of the old shape to the same table, log line and the new event', () => {
    // A save from `main` holds the action `{ ids }` of a `discardFromHand` stage and the record `discard` that names
    // the cards; the draw after it in the same stage.
    const t = table();
    const ran = runStage(initialGameState(t), order([discardFromHand(1), draw(2)]), { ids: ['h2'] })!;
    expect(ids(ran.table.hand)).toEqual(['h1', 'h3', 'd0', 'd1']);
    expect(ids(ran.table.discard)).toEqual(['h2']);
    expect(ran.record).toMatchObject({ step: 'discard', cards: ['h2'] });
    const old = { step: 'discard', cards: ['h2'] } as EffectStepRecord;
    expect(isPlayEffectRecord({ steps: [old] })).toBe(true);
    expect(logEntryText(orderUsed(old))).toContain('discarded h2');
    expect(gameEventsOf(orderUsed(old), ran.table)).toEqual([
      { kind: 'discarded', from: 'hand', cards: [{ id: 'h2', name: 'h2' }], count: 1, step: 'cards.discarded' },
    ]);
  });

  it('gives a different event from a discard of the top of the draw deck', () => {
    const top = { step: 'download', cards: ['x'], discardedTop: 2 } as EffectStepRecord;
    // The download shuffled the draw deck (#2356): a download is read as shuffled unless `shuffled` is false. It took
    // the card into the hand (#2357), which no longer holds it, so the card is named alone.
    expect(gameEventsOf(orderUsed(top), table())).toEqual([
      { kind: 'discarded', from: 'drawDeckTop', count: 2, step: 'cards.discarded' },
      { kind: 'downloaded', cards: [{ name: 'x' }], to: 'hand', step: 'cards.downloaded' },
      { kind: 'shuffled', pile: 'drawDeck', withHand: false, step: 'cards.shuffled' },
    ]);
  });
});
