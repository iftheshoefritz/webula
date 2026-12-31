// Issue #2355 (7a3 of #2297, part of #2266): the verb draw on the move primitive. Play and Draw Cards › Drawing Cards
// (p. 8): "You may pay one counter to draw a card." A card's draw moves the top of the draw deck into the hand through
// `moveCards`, keeps the records the kind wrote before, so a saved game reads the same, and gives `drew` as the manual
// Draw does. The cards are invented.
import { drawCards, runDraw } from '../../../app/decks/practice/game/instructions/draw';
import { isPlayEffectRecord, type EffectStepRecord, type RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { recordStepName, runStage } from '../../../app/decks/practice/game/runStage';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { draw, drawUpTo, type DrawInstruction, type EffectStage, type Instruction } from '../../../lib/effectSteps';
import { STEP_OF_EVENT } from '../../../lib/triggers/model';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type = 'event'): CardInstance => ({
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
  face: 'down',
});
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

// The hand holds h0; the draw deck d0 to d2, d0 on top.
const table = (): TableState => ({
  ...initialTableState,
  hand: [{ ...card('h0'), face: 'up' }],
  drawDeck: ['d0', 'd1', 'd2'].map((id) => card(id)),
});

const effect = (...steps: EffectStepRecord[]) => ({ steps });
const orderUsed = (...records: EffectStepRecord[]): RecordEntry => ({
  kind: 'orderUsed',
  turn: 1,
  id: 'src',
  card: 'src',
  order: 0,
  effect: effect(...records),
});
const drews = (entry: RecordEntry, t: TableState) => gameEventsOf(entry, t).filter((e) => e.kind === 'drew');
const stage = (...steps: Instruction[]): EffectStage => ({ index: 0, lead: steps[0], steps, may: false });
const spend = (...steps: Instruction[]) => ({ kind: 'spend' as const, slot: 0, stage: stage(...steps) });
const context = (t: TableState) => ({ start: t, anyCompleted: false });

describe('the verb draw (#2355)', () => {
  it('keeps its kind and record name, and its event is the manual Draw’s', () => {
    expect(draw(2)).toEqual({ kind: 'draw', count: { kind: 'fixed', count: 2 } });
    expect(recordStepName(draw(2))).toBe('draw');
    expect(recordStepName(drawUpTo(3))).toBe('draw');
    expect(STEP_OF_EVENT.drew).toBe('cards.drawn');
  });

  it('draws the top of the draw deck into the hand, in order and face up, and emits drew by count', () => {
    const ran = runDraw(table(), draw(2), {}, context(table()))!;
    expect(ids(ran.table.hand)).toEqual(['h0', 'd0', 'd1']);
    expect(ran.table.hand.map((c) => c.face)).toEqual(['up', 'up', 'up']);
    expect(ids(ran.table.drawDeck)).toEqual(['d2']);
    expect(ran.count).toBe(2);
    expect(drews(orderUsed({ step: 'draw', count: ran.count }), ran.table)).toEqual([{ kind: 'drew', count: 2, step: 'cards.drawn' }]);
  });

  it('draws no more than the draw deck holds, and a draw of no card emits no event', () => {
    expect(drawCards(table(), 5)!.count).toBe(3);
    const empty = { ...table(), drawDeck: [] };
    const ran = drawCards(empty, 2)!;
    expect(ran).toEqual({ table: empty, count: 0 });
    expect(drews(orderUsed({ step: 'draw', count: 0 }), empty)).toEqual([]);
    expect(drews(orderUsed({ step: 'skipped' } as unknown as EffectStepRecord), empty)).toEqual([]);
  });

  it('gives a drew for a draw after the first step of its stage, from the tail of the record', () => {
    const ran = runStage(initialGameState(table()), spend(draw(1), draw(2)), {})!;
    expect(ids(ran.table.hand)).toEqual(['h0', 'd0', 'd1', 'd2']);
    expect(ran.record).toEqual({ step: 'draw', count: 1, drew: 2 });
    expect(drews(orderUsed(ran.record), ran.table).map((e) => e.kind === 'drew' && e.count)).toEqual([1, 2]);
  });

  it('refuses an input that does not fit its count, and leaves the table unchanged', () => {
    const t = table();
    expect(runDraw(t, drawUpTo(2), {}, context(t))).toBeNull();
    const personnelCost: DrawInstruction = { kind: 'draw', count: { kind: 'personnelCost' } };
    expect(runDraw(t, personnelCost, { personnelId: 'nobody' }, context(t))).toBeNull();
    expect(runStage(initialGameState(t), spend(drawUpTo(2)), {})).toBeNull();
    expect(ids(t.hand)).toEqual(['h0']);
    expect(ids(t.drawDeck)).toEqual(['d0', 'd1', 'd2']);
  });

  it('replays a saved stage of the old shape to the same table, log line and the new event', () => {
    // A save from `main` holds the action `{ count }` of an up-to draw and the record `draw` with the count it drew.
    const ran = runStage(initialGameState(table()), spend(drawUpTo(3)), { count: 2 })!;
    expect(ids(ran.table.hand)).toEqual(['h0', 'd0', 'd1']);
    expect(ids(ran.table.drawDeck)).toEqual(['d2']);
    const old = { step: 'draw', count: 2 } as EffectStepRecord;
    expect(ran.record).toEqual(old);
    expect(isPlayEffectRecord(effect(old))).toBe(true);
    expect(logEntryText(orderUsed(old))).toContain('drew 2 cards');
    expect(drews(orderUsed(old), ran.table)).toEqual([{ kind: 'drew', count: 2, step: 'cards.drawn' }]);
  });

  it('draws nothing and logs that no card was chosen for "Choose none" of a "may" personnel cost (#2365)', () => {
    const t = table();
    const may: DrawInstruction = { kind: 'draw', count: { kind: 'personnelCost' }, may: true };
    const ran = runDraw(t, may, {}, context(t))!;
    expect(ran).toEqual({ table: t, count: 0, wanted: 0, noneChosen: true });
    const staged = runStage(initialGameState(t), spend(may), {})!;
    expect(staged.record).toEqual({ step: 'draw', count: 0, noneChosen: true });
    expect(isPlayEffectRecord(effect(staged.record))).toBe(true);
    expect(logEntryText(orderUsed(staged.record))).toContain('chose no card');
    expect(drews(orderUsed(staged.record), staged.table)).toEqual([]);
    // A required choice keeps refusing no personnel.
    expect(runDraw(t, { kind: 'draw', count: { kind: 'personnelCost' } }, {}, context(t))).toBeNull();
  });
});
