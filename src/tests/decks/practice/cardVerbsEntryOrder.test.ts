// Issue #3304 (batch 10 of #3184): the loop reads an entry's effect records between the modules' `beforeRecords` and
// their `fromEntry`, so the discards and the removals of one entry keep their order within each kind, and a saved
// offer's address `{ kind, n }` (#3260) finds the same event. Each case is an entry that gives one of these kinds from
// more than one source (its cost, a prevent's instead, its effect's records), and compares the live loop
// (`gameEventsOf`) with the frozen `legacyGameEventsOf`, kind by kind. The cards are invented.
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { legacyGameEventsOf } from '../../../app/decks/practice/savedTargetMigration';
import type { EffectStepRecord, PlayEffectRecord, RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialTableState, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import type { GameEvent } from '../../../lib/triggers/model';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    cost: '2',
  } as CardInstance['card'],
  face: 'up',
  ...extra,
});

// The discard pile holds every card the entries discard or remove; Cal and Dee are removed from the game.
const table: TableState = {
  ...initialTableState,
  segment: 'orders',
  discard: [
    card('cal', 'Cal', { removedFromGame: true }),
    card('dee', 'Dee', { removedFromGame: true }),
    card('eve', 'Eve'),
    card('fay', 'Fay'),
    card('gus', 'Gus'),
    card('hal', 'Hal'),
  ],
};

const entry = (e: Record<string, unknown>): RecordEntry => ({ turn: 2, segment: 'orders', ...e }) as unknown as RecordEntry;
const effect = (...steps: Record<string, unknown>[]): PlayEffectRecord => ({ steps: steps as unknown as EffectStepRecord[] });
const previous = entry({ kind: 'segment', to: 'orders' });

const KINDS = ['discarded', 'removedFromGame'] as const;

/** The events of each kind, in order, each as the names of its cards. */
const byKind = (events: GameEvent[]) =>
  Object.fromEntries(
    KINDS.map((kind) => [kind, events.filter((e) => e.kind === kind).map((e) => ('cards' in e ? (e.cards ?? []).map((c) => c.name) : []))]),
  );

/** Asserts that the live loop and the frozen order give the same events of each kind, in the same order. */
function sameOrder(e: RecordEntry): ReturnType<typeof byKind> {
  const live = byKind(gameEventsOf(e, table, previous));
  expect(live).toEqual(byKind(legacyGameEventsOf(e, table, previous)));
  return live;
}

describe('the order of the discards and removals of one entry (#3304)', () => {
  it("an order: the records' discards, then the cost's top discards, then its hand discards", () => {
    const order = entry({
      kind: 'orderUsed',
      id: 'int',
      card: 'Snap Decision',
      order: 0,
      cost: { parts: [{ discardedTop: ['Gus'] }, { discarded: ['Hal'] }] },
      effect: effect({ step: 'discard', cards: ['Eve'] }, { step: 'discard', fromTop: true, cards: ['Fay'] }),
    });
    expect(sameOrder(order).discarded).toEqual([['Eve'], ['Fay'], ['Gus'], ['Hal']]);
  });

  it("a trigger: the instead's removal, then the records' removals", () => {
    const trigger = entry({
      kind: 'triggerUsed',
      card: 'Snap Decision',
      target: { kind: 'stopped', n: 0 },
      prevented: { instead: 'remove', cards: ['Cal'] },
      effect: effect({ step: 'remove', eventSubject: ['Dee'] }),
    });
    expect(sameOrder(trigger).removedFromGame).toEqual([['Cal'], ['Dee']]);
  });

  it("a trigger: the records' discards, then the cost's top and hand discards", () => {
    const trigger = entry({
      kind: 'triggerUsed',
      card: 'Snap Decision',
      target: { kind: 'stopped', n: 0 },
      cost: { parts: [{ discardedTop: ['Gus'] }, { discarded: ['Hal'] }] },
      effect: effect({ step: 'discard', cards: ['Eve'] }),
    });
    expect(sameOrder(trigger).discarded).toEqual([['Eve'], ['Gus'], ['Hal']]);
  });
});
