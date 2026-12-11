// Issue #2357 (7b1 of #2297): the verb download into the hand and onto the draw deck. Rulebook v4, Play and Draw Cards ›
// Important Game Terms (p. 9): "Download: When a card allows you to download a card, you may search your deck for that
// card and put that card into play (or, if stated, into your hand). Then shuffle your deck." The cards move through the
// move primitive, the record keeps the shape the kind wrote, so a saved game reads the same, and each download emits
// `downloaded`, with the cards and where they went. The cards are invented.
import { downloadIntoHand, downloadOntoDrawDeck } from '../../../app/decks/practice/game/download';
import type { PendingOrder } from '../../../app/decks/practice/game/pending';
import { isPlayEffectRecord, type EffectStepRecord, type RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { recordStepName, runStage } from '../../../app/decks/practice/game/runStage';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { downloadedEventsOf, gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { download, shuffle, stagesOf, type DownloadStep, type EffectStep } from '../../../lib/effectSteps';
import { STEP_OF_EVENT } from '../../../lib/triggers/model';
import { TIMING_EVENTS } from '../../../lib/cards';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', type, name: id, originalName: id } as CardInstance['card'],
  face: 'down',
});
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

// The hand holds h1; the draw deck the events d0 and d1 and the equipment q0.
const table = (): TableState => ({
  ...initialTableState,
  hand: [{ ...card('h1', 'event'), face: 'up' }],
  drawDeck: [card('d0', 'event'), card('q0', 'equipment'), card('d1', 'event')],
});

const orderUsed = (...steps: EffectStepRecord[]): RecordEntry => ({ kind: 'orderUsed', turn: 1, id: 'src', card: 'src', order: 0, effect: { steps } });
const order = (steps: EffectStep[], i = 0) => ({ kind: 'order' as const, pending: { id: 'src' } as PendingOrder, stage: stagesOf(steps)[i] });
const events = (upTo: number) => download(upTo, 'an event', [{ types: ['event'] }]);
const onTop: DownloadStep = { ...events(1), to: { kind: 'drawDeckTop' } };

describe('the verb download into the hand and onto the draw deck (#2357)', () => {
  it('keeps the kind, its builder and its record name, and has a step of its own', () => {
    expect(events(2)).toMatchObject({ kind: 'download', to: { kind: 'hand' } });
    expect(recordStepName(events(2))).toBe('download');
    expect(STEP_OF_EVENT.downloaded).toBe('cards.downloaded');
    expect(TIMING_EVENTS).toContain('cards.downloaded');
  });

  it('moves the cards from the draw deck into the hand through the move primitive, and onto the deck after the shuffle', () => {
    const t = table();
    const hand = downloadIntoHand(t, ['d1', 'd0'])!;
    expect(ids(hand.hand)).toEqual(['h1', 'd1', 'd0']);
    expect(ids(hand.drawDeck)).toEqual(['q0']);
    expect(ids(downloadOntoDrawDeck(hand, 'd1')!.drawDeck)).toEqual(['d1', 'q0']);
    // A card not in the draw deck is refused, and nothing moves.
    expect(downloadIntoHand(t, ['d0', 'h1'])).toBeNull();
    // A stage: into the hand, then the shuffle in the order the action carries.
    const ran = runStage(initialGameState(t), order([events(2), shuffle()]), { ids: ['d0', 'd1'], order: ['q0'] })!;
    expect(ids(ran.table.hand)).toEqual(['h1', 'd0', 'd1']);
    expect(ran.record).toEqual({ step: 'download', cards: ['d0', 'd1'] });
    // Onto the top of the draw deck: the shuffle leaves it on top.
    const top = runStage(initialGameState(t), order([onTop, shuffle()]), { ids: ['d1'], order: ['q0', 'd0'] })!;
    expect(ids(top.table.drawDeck)).toEqual(['d1', 'q0', 'd0']);
    expect(ids(top.table.hand)).toEqual(['h1']);
    expect(top.record).toEqual({ step: 'download', cards: ['d1'], placed: 'on top of the draw deck' });
  });

  it('reads its event from each record shape the kind wrote', () => {
    const t = table();
    const inHand = { ...t, hand: [...t.hand, card('d0', 'event')] };
    expect(downloadedEventsOf(inHand, { steps: [{ step: 'download', cards: ['d0'] } as EffectStepRecord] })).toEqual([
      { kind: 'downloaded', cards: [{ id: 'd0', name: 'd0' }], to: 'hand' },
    ]);
    expect(downloadedEventsOf(t, { steps: [{ step: 'download', cards: ['d1'], placed: 'on top of the draw deck' } as EffectStepRecord] })).toEqual([
      { kind: 'downloaded', cards: [{ id: 'd1', name: 'd1' }], to: 'drawDeckTop' },
    ]);
    expect(gameEventsOf(orderUsed({ step: 'download', cards: ['d0'], shuffled: false } as EffectStepRecord), inHand)).toEqual([
      { kind: 'downloaded', cards: [{ id: 'd0', name: 'd0' }], to: 'hand', step: 'cards.downloaded' },
    ]);
    // The other destinations, a copy of a commanded personnel, a play from the draw deck, no card, or skipped: none yet.
    const none = (s: EffectStepRecord, played?: ReadonlySet<string>) => expect(downloadedEventsOf(t, { steps: [s] }, played)).toEqual([]);
    none({ step: 'download', cards: ['d0'], placed: 'into its away team' } as EffectStepRecord);
    none({ step: 'download', cards: ['d0'], copyOf: 'p1' } as EffectStepRecord);
    none({ step: 'download', cards: ['d0'] } as EffectStepRecord, new Set(['d0']));
    none({ step: 'download', cards: [] } as EffectStepRecord);
    none({ step: 'download', skipped: true } as EffectStepRecord);
  });

  it('gives no hand event for a download with play, whose move from the draw deck is in the same entry', () => {
    const entry: RecordEntry = {
      kind: 'move',
      turn: 1,
      moves: [{ cards: ['d0'], from: { kind: 'drawDeck' }, to: { kind: 'crew', ship: 's1' } }],
      effectOf: { target: { entry: 0 } as never, card: 'src', effect: { steps: [{ step: 'download', cards: ['d0'], shuffled: false } as EffectStepRecord] } },
    };
    expect(gameEventsOf(entry, table()).filter((e) => e.kind === 'downloaded')).toEqual([]);
  });

  it('replays a saved stage of the old shape to the same table, log line and the new event', () => {
    // A save from `main` holds the action `{ ids, order }` of a download stage onto the top of the draw deck and the
    // record `download` with `placed`.
    const ran = runStage(initialGameState(table()), order([onTop, shuffle()]), { ids: ['d0'], order: ['d1', 'q0'] })!;
    expect(ids(ran.table.drawDeck)).toEqual(['d0', 'd1', 'q0']);
    const old = { step: 'download', cards: ['d0'], placed: 'on top of the draw deck' } as EffectStepRecord;
    expect(ran.record).toEqual(old);
    expect(isPlayEffectRecord({ steps: [old] })).toBe(true);
    expect(logEntryText(orderUsed(old))).toContain('downloaded d0');
    expect(logEntryText(orderUsed(old))).toContain('placed it on top of the draw deck');
    expect(gameEventsOf(orderUsed(old), ran.table)).toContainEqual({ kind: 'downloaded', cards: [{ id: 'd0', name: 'd0' }], to: 'drawDeckTop', step: 'cards.downloaded' });
  });

  it('refuses a stage whose pick does not fit, and leaves the table unchanged', () => {
    const t = table();
    const state = initialGameState(t);
    // The equipment fails the test; three cards are more than the step takes; a card not in the draw deck.
    expect(runStage(state, order([events(2), shuffle()]), { ids: ['q0'] })).toBeNull();
    expect(runStage(state, order([events(2), shuffle()]), { ids: ['d0', 'd1', 'q0'] })).toBeNull();
    expect(runStage(state, order([events(2), shuffle()]), { ids: ['h1'] })).toBeNull();
    expect(ids(t.hand)).toEqual(['h1']);
    expect(ids(t.drawDeck)).toEqual(['d0', 'q0', 'd1']);
  });
});
