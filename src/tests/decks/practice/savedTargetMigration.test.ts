// Issue #3260: an offer's event is addressed by its kind and its index among the events of that kind
// (`TriggerEventAddress`), no longer by its position in the list of its entry's events, and a save before version 7
// converts its positions once, on load (`withSavedTargets`), through the frozen list of version 6 (`legacyEventsOf`).
//
// The responses are invented cards, whose rows the trigger registry is mocked to hold: Grim Tally hears a kill, Quiet
// Watch a stop, Top Notice a discard, and Recount the 5.b window, "checking … mission requirements". Each scores a point.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { effectiveRecord } from '../../../app/decks/practice/game/record/facts';
import { isTriggerTarget, type RecordEntry, type TriggerTarget } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { fromSavedGame, toSavedGame, toSavedHistory } from '../../../app/decks/practice/savedGame';
import { legacyEventsOf, legacyGameEventsOf, withSavedTargets } from '../../../app/decks/practice/savedTargetMigration';
import { withSavedEffects } from '../../../app/decks/practice/savedEffectMigration';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { eventAddressesOf, pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { discardFromHand, score } from '../../../lib/effectSteps';
import type { TimingEvent } from '../../../lib/cards';
import type { GameEvent, GameEventKind, TriggerRow } from '../../../lib/triggers';
import type { DeckList } from '../../../types';

const mockRow = (title: string, kind: GameEventKind, steps: TriggerRow['steps'] = [score(1)]): TriggerRow => ({
  title,
  text: `When it happens, you may score 1 point.`,
  source: 'core',
  event: { kind } as TriggerRow['event'],
  may: true,
  steps,
});
const mockRows: TriggerRow[] = [
  mockRow('Grim Tally', 'killed'),
  mockRow('Quiet Watch', 'stopped'),
  // Two stages, so a use stands in progress until the player picks the discard.
  mockRow('Top Notice', 'discarded', [discardFromHand(1), score(1)]),
  mockRow('Recount', 'checkingRequirements'),
];
jest.mock('../../../lib/triggers', () => {
  const actual = jest.requireActual('../../../lib/triggers');
  const of = (kind: string) => mockRows.filter((r) => r.event.kind === kind);
  return {
    ...actual,
    triggerRowsAtStep: (step: TimingEvent, kind: GameEventKind) => [...actual.triggerRowsAtStep(step, kind), ...of(kind)],
    triggerRowsAt: (event: GameEvent) => [...actual.triggerRowsAt(event), ...of(event.kind)],
    triggerRowsOf: (name: string) => {
      const mine = mockRows.filter((r) => name.startsWith(r.title));
      return mine.length ? mine : actual.triggerRowsOf(name);
    },
  };
});
jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
});
const named = (id: string, name: string, type: string) => card(id, { type, name: name.toLowerCase(), originalName: name, cost: '1' });
const person = (id: string, name: string) => card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '2' });
const mission = (id: string, name: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype: 'p', quadrant: 'a', span: '2' });

// Home Base holds Bea in its away team; the discard pile the cards the order's cost killed and discarded; the hand one card.
const table = (extra: Partial<TableState> = {}): TableState => ({
  ...initialTableState,
  turn: 2,
  segment: 'orders',
  core: [named('grim', 'Grim Tally', 'event'), named('quiet', 'Quiet Watch', 'event'), named('top', 'Top Notice', 'event')],
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? mission('m0', 'Home Base') : null,
    ships: [],
    awayTeam: i === 0 ? [person('bea', 'Bea')] : [],
    underMission: [],
  })),
  discard: [person('cal', 'Cal'), named('deck', 'Deck Card', 'event'), named('held', 'Held Card', 'event')],
  hand: [named('hc', 'Hand Card', 'event')],
  ...extra,
});

// An order of an invented card whose cost killed Cal, stopped Bea, and discarded the top of the draw deck and a card of
// the hand: a kill, a stop and two discards in one entry.
const ORDER = {
  kind: 'orderUsed',
  turn: 2,
  segment: 'orders',
  id: 'ord',
  order: 0,
  card: 'Old Order',
  cost: { killedPersonnel: ['Cal'], stopped: ['Bea'], discardedTop: ['Deck Card'], discarded: ['Held Card'] },
  effect: { steps: [] },
} as unknown as RecordEntry;

const send = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(gameReducer, game);
const offerOf = (game: GameState, name: string, n = 0): TriggerOffer => pendingTriggersOf(game).filter((o) => o.name === name)[n];
const offered = (game: GameState) => pendingTriggersOf(game).map((o) => ({ name: o.name, target: o.target }));

// The mixed entry: Grim Tally used, the first Top Notice skipped; Quiet Watch and the second Top Notice stand.
const mixed = (): GameState => {
  const start: GameState = { ...initialGameState(table()), log: [ORDER] };
  const used = send(start, { type: 'useTrigger', target: offerOf(start, 'Grim Tally').target });
  return send(used, { type: 'skipTrigger', target: offerOf(used, 'Top Notice').target });
};

// The 5.b window of an attempt at Home Base with the stack empty: Recount used once, its next round standing.
const round = (): GameState => {
  const face = table({ attempt: { missionIndex: 0, phase: 'face' } as TableState['attempt'], core: [named('rc', 'Recount', 'event')] });
  const phase = { kind: 'attemptPhase', turn: 2, segment: 'orders', phase: 'face', mission: 'Home Base' } as unknown as RecordEntry;
  const start: GameState = { ...initialGameState(face), log: [phase] };
  return send(start, { type: 'useTrigger', target: offerOf(start, 'Recount').target });
};

// The position of version 6 of `target`, read with `table` and `log`: its event's place in the list of its entry, or,
// for a round window, the count of the entry's own events plus its round.
function positionOf(target: TriggerTarget, table: TableState, log: RecordEntry[]): number {
  const effective = effectiveRecord(log);
  const events = legacyEventsOf(effective, target.entry, table);
  const k = eventAddressesOf(events).findIndex((a) => a.kind === target.event.kind && a.n === target.event.n);
  if (k >= 0) return k;
  return legacyGameEventsOf(effective[target.entry], table, effective[target.entry - 1]).length + target.event.n;
}

// `value` with every address in it written back in the form of version 6.
function legacyOf<T>(value: T, table: TableState, log: RecordEntry[]): T {
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== 'object') return v;
    if (isTriggerTarget(v)) return { ...v, event: positionOf(v, table, log) };
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
  };
  return walk(value) as T;
}

// `game` as a save of version 6 held it, every table and entry with the addresses of version 6.
const asVersion6 = (game: GameState): GameState => ({
  table: legacyOf(game.table, game.table, game.log),
  log: legacyOf(game.log, game.table, game.log),
  undo: game.undo.map((t, k) => legacyOf(t, game.table, game.log.slice(0, game.log.length - game.undo.length + k))),
  redo: legacyOf(game.redo, game.table, game.log),
});

describe('the address of an offer’s event (#3260)', () => {
  it('names the kind and the index among the events of that kind', () => {
    const start: GameState = { ...initialGameState(table()), log: [ORDER] };
    expect(offered(start)).toEqual([
      { name: 'Grim Tally', target: { entry: 0, source: 'grim', row: 0, event: { kind: 'killed', n: 0 } } },
      { name: 'Quiet Watch', target: { entry: 0, source: 'quiet', row: 0, event: { kind: 'stopped', n: 0 } } },
      { name: 'Top Notice', target: { entry: 0, source: 'top', row: 0, event: { kind: 'discarded', n: 0 } } },
      { name: 'Top Notice', target: { entry: 0, source: 'top', row: 0, event: { kind: 'discarded', n: 1 } } },
    ]);
  });

  it('gives a round window its kind and its round', () => {
    const used = round();
    expect(offerOf(used, 'Recount').target.event).toEqual({ kind: 'checkingRequirements', n: 1 });
  });

  it('accepts no position in place of an address', () => {
    expect(isTriggerTarget({ entry: 0, source: 'grim', row: 0, event: 0 })).toBe(false);
    expect(isTriggerTarget({ entry: 0, source: 'grim', row: 0, event: { kind: 'killed', n: 0 } })).toBe(true);
  });
});

describe('a save of version 6 (#3260)', () => {
  it('converts a mixed entry’s positions, so the same offers stand', () => {
    const game = mixed();
    expect(offered(game).map((o) => o.name)).toEqual(['Quiet Watch', 'Top Notice']);
    const old = asVersion6(game);
    expect(old.log.map((e) => (e as { target?: { event?: unknown } }).target?.event)).toEqual([undefined, 0, 2]);
    const restored = withSavedTargets(old);
    expect(restored.log).toEqual(game.log);
    expect(offered(restored)).toEqual(offered(game));
  });

  it('converts a 5.b round to its round', () => {
    const game = round();
    const restored = withSavedTargets(asVersion6(game));
    expect(restored.log).toEqual(game.log);
    expect(offered(restored)).toEqual(offered(game));
  });

  it('gives the same offers after an undo and a redo of the load', () => {
    const game = send(mixed(), { type: 'undo' });
    const restored = withSavedTargets(asVersion6(game));
    expect(offered(restored)).toEqual(offered(game));
    expect(offered(send(restored, { type: 'undo' }))).toEqual(offered(send(game, { type: 'undo' })));
    expect(offered(send(restored, { type: 'redo' }))).toEqual(offered(send(game, { type: 'redo' })));
  });

  it('loads through the save, with its history', () => {
    const game = send(mixed(), { type: 'undo' });
    const old = asVersion6(game);
    const cards = [
      ...game.table.core,
      ...game.table.discard,
      ...game.table.hand,
      ...game.table.missions.flatMap((m) => [m.mission!, ...m.awayTeam].filter(Boolean)),
    ];
    const deck: DeckList = Object.fromEntries(cards.map((c) => [c.id, { count: 1, row: c.card! }])) as DeckList;
    const save = { ...toSavedGame(old.table, deck, 'drive', 'file-1', undefined, old.log), version: 6 };
    const restored = fromSavedGame(JSON.stringify(save), {}, toSavedHistory(old, deck))!;
    expect(restored.log).toEqual(game.log);
    const loaded = { table: restored.table, log: restored.log, undo: restored.undo, redo: restored.redo };
    expect(offered(loaded)).toEqual(offered(game));
    expect(offered(send(loaded, { type: 'undo' }))).toEqual(offered(send(game, { type: 'undo' })));
    expect(offered(send(loaded, { type: 'redo' }))).toEqual(offered(send(game, { type: 'redo' })));
  });
});

describe('a save of version 5 or earlier (#3260)', () => {
  it('converts the positions first, then takes the trigger in progress from the record', () => {
    // Top Notice taken on the second discard, with no stage done yet: a trigger in progress, which a save of version 3
    // lacks on its table.
    const start: GameState = { ...initialGameState(table()), log: [ORDER] };
    const taken = send(start, { type: 'useTrigger', target: offerOf(start, 'Top Notice', 1).target });
    const inProgress = taken.table.effect?.trigger;
    expect(inProgress?.target.event).toEqual({ kind: 'discarded', n: 1 });
    const old = asVersion6(taken);
    const { effect: _dropped, ...bare } = old.table;
    const restored = withSavedEffects(withSavedTargets({ ...old, table: bare as TableState }), 3);
    expect(restored.table.effect?.trigger).toEqual(inProgress);
    expect(restored.log).toEqual(taken.log);
    expect(offered(restored)).toEqual(offered(taken));
  });
});

describe('the order of the readers (#3260)', () => {
  // A test double of `gameEvents.ts` whose readers of one entry run in another order: its stops before its kills.
  const reordered = (events: GameEvent[]): GameEvent[] => [
    ...events.filter((e) => e.kind === 'stopped'),
    ...events.filter((e) => e.kind !== 'stopped'),
  ];

  it('moves no address of a new game', () => {
    const game = mixed();
    const start: GameState = { ...initialGameState(table()), log: [ORDER] };
    let moved: { start: ReturnType<typeof offered>; game: ReturnType<typeof offered> } | undefined;
    jest.isolateModules(() => {
      jest.doMock('../../../app/decks/practice/gameEvents', () => {
        // Read through, not spread: the module is still loading while its cycle reads it.
        const actual = jest.requireActual('../../../app/decks/practice/gameEvents');
        const gameEventsOf = (...args: unknown[]) => reordered(actual.gameEventsOf(...args));
        return new Proxy(actual, { get: (target, key) => (key === 'gameEventsOf' ? gameEventsOf : target[key]) });
      });
      // The reducer first, in the order this file's imports load the modules, whose cycle needs it.
      require('../../../app/decks/practice/game/gameReducer');
      const other = require('../../../app/decks/practice/triggers') as typeof import('../../../app/decks/practice/triggers');
      const of = (g: GameState) => other.pendingTriggersOf(g).map((o) => ({ name: o.name, target: o.target }));
      moved = { start: of(start), game: of(game) };
    });
    const byName = (a: { name: string; target: TriggerTarget }, b: { name: string; target: TriggerTarget }) =>
      JSON.stringify(a).localeCompare(JSON.stringify(b));
    expect(moved!.start.map((o) => o.name)).toEqual(['Quiet Watch', 'Grim Tally', 'Top Notice', 'Top Notice']);
    expect([...moved!.start].sort(byName)).toEqual([...offered(start)].sort(byName));
    expect([...moved!.game].sort(byName)).toEqual([...offered(game)].sort(byName));
  });
});
