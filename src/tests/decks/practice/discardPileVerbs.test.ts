// Issue #2329 (part 5a of #2295): the verbs destroy, discard and kill on the move primitive to the discard pile.
// Rulebook v4, Play and Draw Cards › Important Game Terms (p. 9): "Discard means that the card comes from a player's
// hand or deck. Destroy and Kill mean that the card comes from in play." Each verb is a row of a selector, records the
// shape of the one-card kind it replaced, so a saved game reads the same, and emits its own event. The cards are
// invented.
import type { EffectStepRecord, RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { runDestroy } from '../../../app/decks/practice/game/instructions/destroy';
import { runDiscard } from '../../../app/decks/practice/game/instructions/discard';
import { killRecordName, runKill } from '../../../app/decks/practice/game/instructions/kill';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { destroyThis, discardTopByDownloadedCost, isAutomaticInstruction, kill, killRandom } from '../../../lib/effectSteps';
import { STEP_OF_EVENT } from '../../../lib/triggers/model';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, cost = '1'): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost, type, name: id, originalName: id } as CardInstance['card'],
  face: 'up',
});
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

// The core holds the event ev with the card on1 placed on it; the draw deck d0 to d3.
const table = (): TableState => ({
  ...initialTableState,
  core: [{ ...card('ev', 'event'), placedOn: [card('on1', 'equipment')] }],
  drawDeck: ['d0', 'd1', 'd2', 'd3'].map((id) => card(id, 'event')),
});

const used = (record: EffectStepRecord): RecordEntry => ({
  kind: 'triggerUsed',
  turn: 1,
  target: { entry: 0, source: 'ev', row: 0, event: { kind: 'played', n: 0 } },
  card: 'ev',
  effect: { steps: [record] },
});

describe('the verbs destroy, discard and kill (#2329)', () => {
  it('are rows of a selector, and keep the record names of the kinds they replaced', () => {
    expect(destroyThis()).toEqual({ kind: 'destroy', of: { kind: 'thisCard' } });
    expect(discardTopByDownloadedCost()).toEqual({ kind: 'discard', of: { kind: 'drawDeckTop', count: { kind: 'downloadedCost' } } });
    expect(kill(2, 'Honor personnel', [{ skills: ['honor'] }])).toEqual({
      kind: 'kill',
      of: { kind: 'picked', upTo: 2, test: [{ skills: ['honor'] }], testText: 'Honor personnel' },
      may: true,
    });
    expect(killRandom()).toEqual({ kind: 'kill', of: { kind: 'randomAboutToFace' } });
    expect(isAutomaticInstruction(destroyThis())).toBe(true);
    expect(isAutomaticInstruction(discardTopByDownloadedCost())).toBe(true);
    expect(isAutomaticInstruction(killRandom())).toBe(false);
    expect(recordStepName(destroyThis())).toBe('destroy');
    expect(recordStepName(discardTopByDownloadedCost())).toBe('discard');
    expect(recordStepName(killRandom())).toBe('killRandom');
    expect(killRecordName(killRandom().of)).toBe('killRandom');
    expect(STEP_OF_EVENT.destroyed).toBe('cards.destroyed');
    expect(STEP_OF_EVENT.discarded).toBe('cards.discarded');
  });

  it("destroys the trigger's own card with the cards on it, and emits a destroy event", () => {
    const ran = runDestroy(table(), destroyThis(), 'ev')!;
    expect(ids(ran.table.core)).toEqual([]);
    expect(ids(ran.table.discard)).toEqual(expect.arrayContaining(['ev', 'on1']));
    // With the card that was on it (#2959).
    expect(ran.record).toEqual({ step: 'destroy', cards: ['ev'], placedOn: [['on1']] });
    expect(gameEventsOf(used(ran.record), ran.table).filter((e) => e.kind === 'destroyed')).toEqual([
      { kind: 'destroyed', cards: [{ id: 'ev', name: 'ev' }], placedOn: [[{ id: 'on1', name: 'on1' }]], step: 'cards.destroyed' },
    ]);
    expect(logEntryText(used(ran.record))).toContain('destroyed ev');
  });

  it('destroys nothing once the card has left the core, and emits no event', () => {
    const gone = { ...table(), core: [] };
    const ran = runDestroy(gone, destroyThis(), 'ev')!;
    expect(ran.table).toBe(gone);
    expect(ran.record).toEqual({ step: 'destroy', cards: [] });
    expect(gameEventsOf(used(ran.record), ran.table).some((e) => e.kind === 'destroyed')).toBe(false);
  });

  it('discards the top of the draw deck, as many as the cost of the download, and emits a discard event by count', () => {
    const ran = runDiscard(table(), discardTopByDownloadedCost(), [card('x', 'personnel', '3')]);
    expect(ids(ran.table.drawDeck)).toEqual(['d3']);
    expect(ids(ran.table.discard)).toEqual(expect.arrayContaining(['d0', 'd1', 'd2']));
    expect(ran.discardedTop).toBe(3);
    const record: EffectStepRecord = { step: 'download', cards: ['x'], discardedTop: ran.discardedTop } as EffectStepRecord;
    expect(gameEventsOf(used(record), ran.table).filter((e) => e.kind === 'discarded')).toEqual([
      { kind: 'discarded', from: 'drawDeckTop', count: 3, step: 'cards.discarded' },
    ]);
    expect(logEntryText(used(record))).toContain('discarded 3 cards from the top of the draw deck');
  });

  it('discards no more than the draw deck holds, and a fixed count', () => {
    expect(runDiscard(table(), discardTopByDownloadedCost(), [card('x', 'personnel', '9')]).discardedTop).toBe(4);
    expect(ids(runDiscard(table(), { kind: 'discard', of: { kind: 'drawDeckTop', count: 2 } }, []).table.drawDeck)).toEqual(['d2', 'd3']);
  });

  it('runs a pick of the player only from the personnel they command, and a random kill with no one about to face kills no one', () => {
    // An order's pick (#2696): none in play, so a pick of none kills no one, and a pick of a card not in play is refused.
    expect(runKill(table(), kill(1, 'personnel', [{}]).of, [])?.record).toEqual({ step: 'kill', cards: [] });
    expect(runKill(table(), kill(1, 'personnel', [{}]).of, ['d0'])).toBeNull();
    const ran = runKill(table(), killRandom().of, []);
    expect(ran?.record).toEqual({ step: 'killRandom', cards: [] });
    expect(gameEventsOf(used(ran!.record), ran!.table).some((e) => e.kind === 'killed')).toBe(false);
  });
});
