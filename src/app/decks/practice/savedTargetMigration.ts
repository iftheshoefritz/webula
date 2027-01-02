// The migration of the offers' addresses of a save before version 7 (#3260). A trigger's address (`TriggerTarget`) held
// its event as a position in the list `pendingTriggersOf` built for the entry, so the order in which the readers of
// `gameEvents.ts` ran was part of every save. Since version 7 it holds the event's kind and its index among the events of
// that kind (`TriggerEventAddress`). The conversion needs the list as version 6 built it: `legacyEventsOf` is a frozen
// copy of `entryEvents`, `effectRecordEventsOf`, `untimedEventsOf` and the list building of `offersAt` as they stood
// then, which calls the same readers in the same order. It serves old saves alone and never grows: a new event kind, a
// new entry kind or a new order of the readers of `gameEvents.ts` leaves it as it is. Nothing else calls it.
//
// It runs once, on the restored game, the same walk as `withSavedEffects`: the log's entries with the restored table,
// each redo step with its own table and the record up to it, then the addresses the tables hold (the trigger in
// progress, the driver of a resolving card and the trigger it holds). An address is converted once, so the table's and
// the log's copies of it stay the same address, and an undo or a redo after the load finds the offers the load did.

import { triggerRowsOf } from '../../../lib/triggers';
import { STEP_OF_EVENT, type GameEvent, type GameEventSegment } from '../../../lib/triggers/model';
import { cardDisplayName } from '../../../lib/cardCount';
import { continuedEventsOf, resolvedEvents } from './game/events/dilemmaFacing';
import { revealedEvent } from './game/events/dilemmaRevealed';
import {
  endedOvercomeEvents,
  exchangedOvercomeEvents,
  movedOvercomeEvents,
  resolvedOvercomeEvents,
  unrevealedOvercomeEvents,
} from './game/events/dilemmaOvercome';
import {
  costHandDiscards,
  costTopDiscards,
  damageRemovedEventsOf,
  discardPileEventsOf,
  downloadedEventsOf,
  exchangedEventsOf,
  insteadRemoved,
  placedEventsOf,
  removedFromGameEventsOf,
  returnedEventsOf,
  shownEventsOf,
  shuffledEventsOf,
  skillGainedEventsOf,
  skillGainedOf,
  takenEventsOf,
} from './game/events/cardVerbs';
import { failedEvents } from './game/events/attemptEnd';
import { attemptEvent, chosenEvent } from './game/events/attemptStart';
import { combatEventsOf } from './game/events/combat';
import { drewEventsOf } from './game/events/draw';
import { costKills, insteadKilled, insteadStopped, placedDilemmaKills, stoppedEventsOf } from './game/events/personnelRemoved';
import { aboutToPlayEvents, interruptPlayedEvents, playedEvents } from './game/events/play';
import { completedEvent } from './game/events/missionCompleted';
import { namedCard, namedCards, names, onTable, stoppedByPlayer, withAttemptInProgress } from './game/events/shared';
import { shipMovedEvents } from './game/events/shipMoved';
import {
  costRecordStopped,
  entrySegment,
  isIndex,
  moveEffects,
  type PlayEffectRecord,
  type RecordEntry,
  type TriggerEventAddress,
  type TriggerTarget,
} from './game/record/entries';
import { effectiveRecord } from './game/record/facts';
import type { RedoStep } from './game/state';
import { findInstanceAnywhere, type TableState } from './tableReducer';
import { eventAddressesOf, rowsAt } from './triggers';

// `effectRecordEventsOf` of version 6.
const legacyEffectEvents = (table: TableState, effect: PlayEffectRecord | null | undefined, played?: ReadonlySet<string>): GameEvent[] => [
  ...drewEventsOf(effect),
  ...exchangedEventsOf(table, effect),
  ...shownEventsOf(table, effect),
  ...stoppedEventsOf(table, effect),
  ...combatEventsOf(table, effect),
  ...placedEventsOf(table, effect),
  ...takenEventsOf(table, effect),
  ...discardPileEventsOf(table, effect),
  ...returnedEventsOf(table, effect),
  ...skillGainedEventsOf(table, effect),
  ...removedFromGameEventsOf(table, effect),
  ...damageRemovedEventsOf(table, effect),
  ...downloadedEventsOf(table, effect, played),
  ...shuffledEventsOf(effect),
];

// `entryEvents` of version 6.
function legacyEntryEvents(entry: RecordEntry, table: TableState): GameEvent[] {
  switch (entry.kind) {
    case 'move': {
      const moves = Array.isArray(entry.moves) ? entry.moves : [];
      if (entry.held === true) return aboutToPlayEvents(table, moves);
      const fromDeck = new Set(moves.flatMap((m) => (m?.from?.kind === 'drawDeck' ? names(m.cards) : [])));
      return [
        ...moves.flatMap((m) => [
          ...playedEvents(table, m),
          ...shipMovedEvents(table, m, entrySegment(entry)),
          ...movedOvercomeEvents(table, m),
          ...(Array.isArray(m?.cards) ? moveEffects(m) : []).flatMap((e) => legacyEffectEvents(table, e, fromDeck)),
        ]),
        ...legacyEffectEvents(table, entry.effectOf?.effect, fromDeck),
      ];
    }
    case 'draw':
      if (entry.from === 'dilemmaPile') return [];
      if (entry.held === true) return [{ kind: 'aboutToDrawCard', count: 1 }];
      return entry.to === 'hand' ? [{ kind: 'drew', count: 1 }] : [];
    case 'openingHand':
      return [{ kind: 'drew', count: typeof entry.count === 'number' ? entry.count : 0, opening: true }];
    case 'attemptStarted':
      return [attemptEvent(table, entry.mission, entry.bot === true)];
    case 'botAttempt':
      return [
        attemptEvent(table, entry.mission, true),
        { kind: 'dilemmasDrawn', count: typeof entry.drew === 'number' ? entry.drew : 0, bot: true },
        chosenEvent(table, entry.mission, entry.unchosen, true),
      ];
    case 'botDrew':
      return [
        { kind: 'dilemmasDrawn', count: typeof entry.drew === 'number' ? entry.drew : 0, bot: true },
        chosenEvent(table, entry.mission, entry.unchosen, true),
      ];
    case 'attemptPhase':
      return entry.phase === 'face' && table.attempt?.botSpend === undefined
        ? [chosenEvent(table, entry.mission, entry.unchosen, false)]
        : [];
    case 'missionCompleted': {
      const event = entry.completed === true ? completedEvent(table, entry) : null;
      const killed = entry.completed === true ? names(entry.effect?.killed) : [];
      const kills: GameEvent[] = killed.length
        ? [{ kind: 'killed', cards: namedCards(table, killed, (f) => f.place === 'discard'), byDilemma: false }]
        : [];
      return [...(event ? [event] : []), ...kills];
    }
    case 'flip': {
      const event = revealedEvent(table, entry);
      const hooks: GameEvent[] = (Array.isArray(entry.hooks) ? entry.hooks : []).flatMap((h) => {
        const cards = names(h?.cards);
        return cards.length && typeof h.by === 'string'
          ? [{ kind: 'stopped' as const, cards: namedCards(table, cards, onTable), byDilemma: true, dilemma: { name: h.by } }]
          : [];
      });
      return [...(event ? [event] : []), ...hooks];
    }
    case 'dilemmaResolved':
      return [...resolvedEvents(table, entry), ...resolvedOvercomeEvents(table, entry)];
    case 'attemptEnded':
      return [...endedOvercomeEvents(table, entry), ...failedEvents(table, entry)];
    case 'stopped':
      return entry.stopped === true ? stoppedByPlayer(table, names(entry.cards)) : [];
    case 'counterLimit':
      return stoppedByPlayer(table, names(entry.stopped));
    case 'chargeCorrected':
      return [
        ...(entry.used?.effect === 'stop' && typeof entry.used.name === 'string'
          ? [{ kind: 'stopped' as const, cards: [{ id: entry.used.id, name: entry.used.name }], byDilemma: false }]
          : []),
        ...costTopDiscards(table, { discardedTop: entry.discarded }),
      ];
    case 'orderUsed':
      return [
        ...costKills(table, entry.cost?.killedPersonnel),
        ...stoppedByPlayer(table, costRecordStopped(entry.cost)),
        ...legacyEffectEvents(table, entry.effect),
        ...(entry.played ? interruptPlayedEvents(table, entry.id, entry.card) : []),
        ...costTopDiscards(table, entry.cost),
        ...costHandDiscards(table, entry.cost, entry.card),
      ];
    case 'playEffect':
    case 'orderEffect':
    case 'triggerEffect':
    case 'stateEffect':
      return legacyEffectEvents(table, entry.effect);
    case 'effectStep':
      return legacyEffectEvents(table, { steps: [entry.step] });
    case 'attemptAbilityUsed':
    case 'attemptAbilityEffect':
      return [
        ...(entry.examinedTop === true && typeof entry.dilemmaId === 'string'
          ? [{ kind: 'cardsExamined' as const, from: 'dilemmaStack' as const, count: 1, ids: [entry.dilemmaId] }]
          : []),
        ...(entry.examinedBottom === true && typeof entry.examinedId === 'string'
          ? [{ kind: 'cardsExamined' as const, from: 'dilemmaStack' as const, count: 1, ids: [entry.examinedId] }]
          : []),
        ...(typeof entry.target === 'string'
          ? skillGainedOf(
              table,
              namedCard(table, entry.target, onTable),
              typeof entry.skill === 'string' && entry.skill ? [entry.skill] : names(entry.skills),
            )
          : []),
        ...(entry.kind === 'attemptAbilityUsed' && entry.played === 'discarded' ? interruptPlayedEvents(table, entry.id, entry.card) : []),
        ...costTopDiscards(table, entry.cost),
        ...costHandDiscards(table, entry.cost, entry.card),
        ...costKills(table, entry.cost?.killedPersonnel),
      ];
    case 'triggerUsed':
      return [
        ...costKills(table, entry.cost?.killedPersonnel),
        ...stoppedByPlayer(table, insteadStopped(entry.prevented)),
        ...costKills(table, insteadKilled(entry.prevented)),
        ...insteadRemoved(table, entry.prevented),
        ...legacyEffectEvents(table, entry.effect),
        ...exchangedOvercomeEvents(table, entry),
        ...unrevealedOvercomeEvents(table, entry),
        ...placedDilemmaKills(table, entry),
        ...(entry.cost?.played && typeof entry.target?.source === 'string'
          ? interruptPlayedEvents(table, entry.target.source, String(entry.card ?? ''))
          : []),
        ...costTopDiscards(table, entry.cost),
        ...costHandDiscards(table, entry.cost, String(entry.card ?? '')),
      ];
    default:
      return [];
  }
}

/** The events of one entry as `gameEventsOf` of version 6 gave them, in its order (`gameEventOrder.test.ts`). */
export function legacyGameEventsOf(entry: RecordEntry, table: TableState, previous?: RecordEntry): GameEvent[] {
  const before: GameEventSegment = previous ? entrySegment(previous) : 'playAndDraw';
  const events: GameEvent[] = [];
  if (entry.kind === 'nextTurn') {
    events.push(
      { kind: 'segmentEnded', segment: before },
      { kind: 'turnStarted', turn: entry.turn },
      { kind: 'segmentStarted', segment: 'playAndDraw' },
    );
  } else {
    if (entry.kind === 'openingHand')
      events.push({ kind: 'turnStarted', turn: entry.turn, first: true }, { kind: 'segmentStarted', segment: 'playAndDraw' });
    events.push(...withAttemptInProgress(table, legacyEntryEvents(entry, table)));
    const after = entrySegment(entry);
    if (after !== before) events.push({ kind: 'segmentEnded', segment: before }, { kind: 'segmentStarted', segment: after });
    if (after === 'discard' && before !== 'discard') events.push({ kind: 'turnEnding', turn: entry.turn });
  }
  return events.map((e) => ({ ...e, step: STEP_OF_EVENT[e.kind] }));
}

// The entries whose downloads and top-of-deck discards `offersAt` of version 6 added to the list of the entry they follow.
const LEGACY_EFFECT_ENTRIES: RecordEntry['kind'][] = ['effectStep', 'playEffect', 'triggerUsed', 'triggerEffect', 'chargeCorrected'];

/**
 * The list of events that `offersAt` of version 6 built for the entry `at` of the effective log `log`, read with
 * `table`, whose positions a save before version 7 held: the entry's own events, then the events of each
 * `dilemmaContinued` of a dilemma's entry, then the events of each `orderEffect` of an order's, then the downloads and
 * the top-of-deck discards of the effects that follow it.
 */
export function legacyEventsOf(log: RecordEntry[], at: number, table: TableState): GameEvent[] {
  const entry = log[at];
  if (!entry) return [];
  const after = log.slice(at + 1);
  return [
    ...legacyGameEventsOf(entry, table, log[at - 1]),
    ...(entry.kind === 'dilemmaResolved'
      ? after.flatMap((e) => (e.kind === 'dilemmaContinued' && e.target === at ? continuedEventsOf(table, e) : []))
      : []),
    ...after.flatMap((e, i) => {
      if (e.kind === 'orderEffect' && e.target === at) return legacyGameEventsOf(e, table, log[at + i]);
      return LEGACY_EFFECT_ENTRIES.includes(e.kind)
        ? legacyGameEventsOf(e, table, log[at + i]).filter(
            (g) => g.kind === 'downloaded' || (g.kind === 'discarded' && g.from === 'drawDeckTop'),
          )
        : [];
    }),
  ];
}

// The windows of version 6 whose position was the count of the entry's own events plus the rounds used there.
const ROUND_KINDS: ReadonlySet<string> = new Set(['aboutToRevealDilemma', 'checkingRequirements', 'inCombat']);

// An address of a save before version 7: the event's position in `legacyEventsOf`.
type LegacyTarget = Omit<TriggerTarget, 'event'> & { event: number };

const isLegacyTarget = (t: unknown): t is LegacyTarget => {
  const x = t as Partial<LegacyTarget> | null | undefined;
  return !!x && typeof x === 'object' && isIndex(x.entry) && typeof x.source === 'string' && isIndex(x.row) && isIndex(x.event);
};

/**
 * The address of version 7 of the legacy address `target`, of a row of the card `card`, read with `table` and the
 * effective log `log`. The event at its position, when the row hears it; otherwise the event of a window with no event
 * of its own at the entry, of the kind the row hears: its round for 3.b, 5.b and a combat, else 0.
 */
export function legacyAddressOf(
  target: LegacyTarget,
  card: string | undefined,
  table: TableState,
  log: RecordEntry[],
): TriggerEventAddress {
  const k = target.event;
  const row = card === undefined ? undefined : triggerRowsOf(card)[target.row];
  const events = legacyEventsOf(log, target.entry, table);
  const event = events[k];
  if (event && target.action === undefined && (!row || rowsAt(event).includes(row))) return eventAddressesOf(events)[k];
  const kind = row?.event.kind ?? event?.kind ?? 'turnEnding';
  const entry = log[target.entry];
  const own = entry ? legacyGameEventsOf(entry, table, log[target.entry - 1]).length : 0;
  return { kind, n: ROUND_KINDS.has(kind) ? Math.max(0, k - own) : 0 };
}

type Convert = (target: unknown, card: unknown) => unknown;

// `entry` with each legacy address it holds converted.
function convertedEntry(entry: RecordEntry, convert: Convert): RecordEntry {
  const e = entry as RecordEntry & Record<string, unknown>;
  let out: Record<string, unknown> = e;
  const set = (key: string, value: unknown) => {
    if (out === e) out = { ...e };
    out[key] = value;
  };
  if ((e.kind === 'triggerUsed' || e.kind === 'triggerEffect' || e.kind === 'triggerSkipped') && isLegacyTarget(e.target))
    set('target', convert(e.target, e.card));
  const many = (held: { targets?: unknown; cards?: unknown }) =>
    Array.isArray(held.targets)
      ? held.targets.map((t, i) => convert(t, Array.isArray(held.cards) ? held.cards[i] : undefined))
      : held.targets;
  if (e.kind === 'triggersPassed' && Array.isArray(e.targets)) set('targets', many(e));
  if (e.declined && typeof e.declined === 'object' && Array.isArray(e.declined.targets))
    set('declined', { ...e.declined, targets: many(e.declined) });
  if ((e.kind === 'dilemmaResolved' || e.kind === 'dilemmaContinued') && Array.isArray(e.uses))
    set(
      'uses',
      e.uses.map((u) =>
        u && typeof u === 'object' && 'target' in u && isLegacyTarget(u.target) ? { ...u, target: convert(u.target, u.card) } : u,
      ),
    );
  return out as RecordEntry;
}

// `table` with each legacy address it holds converted: its trigger in progress, and each resolving card's driver and the
// trigger it holds.
function convertedTable(table: TableState, convert: Convert): TableState {
  const effect = table.effect;
  if (!effect) return table;
  const trigger = effect.trigger && isLegacyTarget(effect.trigger.target);
  const resolving = effect.resolving?.map((r) => {
    const driver =
      r.driver?.kind === 'trigger' && isLegacyTarget(r.driver.target)
        ? { ...r.driver, target: convert(r.driver.target, undefined) as TriggerTarget }
        : r.driver;
    const held =
      r.held?.trigger && isLegacyTarget(r.held.trigger.target)
        ? { ...r.held, trigger: { ...r.held.trigger, target: convert(r.held.trigger.target, r.held.trigger.card) as TriggerTarget } }
        : r.held;
    return driver === r.driver && held === r.held ? r : { ...r, ...(driver ? { driver } : {}), ...(held ? { held } : {}) };
  });
  if (!trigger && resolving?.every((r, i) => r === effect.resolving?.[i])) return table;
  return {
    ...table,
    effect: {
      ...effect,
      ...(trigger && effect.trigger
        ? { trigger: { ...effect.trigger, target: convert(effect.trigger.target, effect.trigger.card) as TriggerTarget } }
        : {}),
      ...(resolving ? { resolving } : {}),
    },
  };
}

/**
 * A restored game of a version before 7 with each of its addresses in the form of version 7 (`TriggerEventAddress`):
 * in the log, in the redo entries and on every table. It runs before `withSavedEffects`, which finds an effect in
 * progress by its address.
 */
export function withSavedTargets<G extends { table: TableState; log: RecordEntry[]; undo: TableState[]; redo: RedoStep[] }>(game: G): G {
  const done = new Map<string, TriggerEventAddress>();
  // A converter for the table and the record (the log and the redo entries up to it) an address was offered with.
  const converter =
    (table: TableState, record: RecordEntry[]): Convert =>
    (target, card) => {
      if (!isLegacyTarget(target)) return target;
      const key = JSON.stringify([target.entry, target.source, target.row, target.event, target.action ?? null, !!target.rule]);
      let address = done.get(key);
      if (!address) {
        const name = typeof card === 'string' ? card : cardOf(table, target.source);
        address = legacyAddressOf(target, name, table, effectiveRecord(record));
        done.set(key, address);
      }
      return { ...target, event: address };
    };
  const { undo, redo } = game;
  const onLog = converter(game.table, game.log);
  const log = game.log.map((e) => convertedEntry(e, onLog));
  const firstUndo = log.length - undo.length;
  // The record of the redo step `j`: the log, then the redo entries up to its own, the last of the list first.
  const redoRecord = (j: number) => [
    ...game.log,
    ...redo
      .slice(j)
      .reverse()
      .map((s) => s.entry),
  ];
  const redoEntries = redo.map((step, j) => convertedEntry(step.entry, converter(step.table, redoRecord(j))));
  return {
    ...game,
    log,
    table: convertedTable(game.table, onLog),
    undo: undo.map((table, k) => convertedTable(table, converter(table, game.log.slice(0, firstUndo + k)))),
    redo: redo.map((step, j) => ({
      ...step,
      entry: redoEntries[j],
      table: convertedTable(step.table, converter(step.table, redoRecord(j))),
    })),
  };
}

// The display name of the card `id`, where the table holds it: the card of a resolving card's driver, whose address
// names no card.
function cardOf(table: TableState, id: string): string | undefined {
  const card = findInstanceAnywhere(table, id)?.instance.card;
  return card ? cardDisplayName(card) : undefined;
}
