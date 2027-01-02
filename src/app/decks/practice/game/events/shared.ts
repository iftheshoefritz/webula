// The contract of the game halves of the event kinds (#3257, batch 1 of #3184): what a module of this folder gives the
// loop of `gameEvents.ts` (`GameEventModule`, with the context it is called with), and the helpers a reader of the log
// needs to find a card the log names on the table. `gameEvents.ts` imports them from here, so each has one copy.
//
// A game half imports none of `gameEvents.ts`, `triggers.ts`, `timing.ts` and the registry (`index.ts`), not even a
// type: what crosses kinds is here (`eventBoundary.test.ts`).

import { cardDisplayName } from '../../../../../lib/cardCount';
import type { GameEvent, GameEventCard, PlayedPlace } from '../../../../../lib/triggers/model';
import type { PlayEffectRecord, RecordEntry, RecordPlace } from '../record/entries';
import type { CardInstance, TableState } from '../../tableReducer';

/**
 * What a module's `fromEntry` is called with, beside the entry and the table: the entry before it (for the segment the
 * turn left), and the events of an effect record, which are every module's `fromRecord` joined. The loop reads the
 * records an entry holds itself (`effectRecordsOf`); a module that builds a record of its own reads it through
 * `recordEvents`, since it may not import the registry.
 */
export interface EntryEventsContext {
  previous?: RecordEntry;
  recordEvents: (effect: PlayEffectRecord | null | undefined, played?: ReadonlySet<string>) => GameEvent[];
}

/** The game half of an event kind: the events it reads from the log, and the group a trigger's cost reads as present. */
export interface GameEventModule<E extends GameEvent = GameEvent> {
  /** The module's events of one entry of the effective log, read with the table it left, after the entry's records. */
  fromEntry: (entry: RecordEntry, table: TableState, context: EntryEventsContext) => GameEvent[];
  /**
   * Its events of the entry that come before the entry's effect records: what a cost or a prevent's instead did, which
   * happened before the effect (`orderUsed`, `triggerUsed`).
   */
  beforeRecords?: (entry: RecordEntry, table: TableState) => GameEvent[];
  /** Its events of an effect's records; `played` names the cards the entry played from the draw deck. */
  fromRecord?: (table: TableState, effect: PlayEffectRecord | null | undefined, played?: ReadonlySet<string>) => GameEvent[];
  /** The group a trigger's cost on an event of the kind reads as present (`triggerCostGroupOf`), the source `sourceId`'s. */
  costGroup?: (table: TableState, event: E, sourceId?: string) => CardInstance[] | undefined;
}

/** A card's display name, or none for an instance with no card. */
export const nameOf = (c: CardInstance): string => (c.card ? cardDisplayName(c.card) : '');

// Every card of the table with its place: the away teams, the ship rows, the crews, the cards placed on the
// mission cards, the ships and the core cards, the core, the resolving zone, and the piles.
export interface Located {
  instance: CardInstance;
  place: PlayedPlace | 'hand' | 'discard' | 'brig' | 'commanded' | 'pile';
  missionIndex?: number;
  shipId?: string;
  // The name of the card it is placed on, or of the ship whose crew it is in.
  on?: string;
}

export function locatedCards(table: TableState): Located[] {
  const out: Located[] = [];
  const placed = (holder: CardInstance, missionIndex: number | undefined, place: PlayedPlace) =>
    (holder.placedOn ?? []).forEach((instance) => out.push({ instance, place, missionIndex, on: nameOf(holder) }));
  table.missions.forEach((slot, missionIndex) => {
    if (slot.mission) placed(slot.mission, missionIndex, 'missionCard');
    slot.awayTeam.forEach((instance) => out.push({ instance, place: 'awayTeam', missionIndex }));
    slot.ships.forEach((ship) => {
      out.push({ instance: ship, place: 'shipRow', missionIndex });
      placed(ship, missionIndex, 'placed');
      (ship.crew ?? []).forEach((instance) => out.push({ instance, place: 'crew', missionIndex, shipId: ship.id, on: nameOf(ship) }));
    });
  });
  table.core.forEach((instance) => {
    out.push({ instance, place: 'core' });
    placed(instance, undefined, 'placed');
  });
  table.resolving.forEach((instance) => out.push({ instance, place: 'resolving' }));
  table.hand.forEach((instance) => out.push({ instance, place: 'hand' }));
  table.discard.forEach((instance) => out.push({ instance, place: 'discard' }));
  (table.botBrig ?? []).forEach((instance) => out.push({ instance, place: 'brig' }));
  // The player's cards the bot took command of (#2450).
  (table.botCommanded ?? []).forEach((instance) => out.push({ instance, place: 'commanded' }));
  table.brig.forEach((instance) => out.push({ instance, place: 'brig' }));
  return out;
}

export const missionName = (table: TableState, index: number | undefined): string => {
  const mission = index === undefined ? undefined : table.missions[index]?.mission;
  return mission ? nameOf(mission) : '';
};

// Whether a located card stands at the place a move logged.
export function atPlace(table: TableState, found: Located, to: RecordPlace): boolean {
  switch (to.kind) {
    case 'awayTeam':
      return found.place === 'awayTeam' && missionName(table, found.missionIndex) === to.mission;
    case 'shipRow':
      return found.place === 'shipRow' && missionName(table, found.missionIndex) === to.mission;
    case 'crew':
      return found.place === 'crew' && found.on === to.ship;
    case 'on':
      return (found.place === 'missionCard' || found.place === 'placed') && found.on === to.card;
    case 'core':
    case 'resolving':
      return found.place === to.kind;
    default:
      return false;
  }
}

// A card the log named, with its instance id where `pick` finds it, the last such card of the place.
export function namedCard(table: TableState, name: string, pick: (f: Located) => boolean): GameEventCard {
  const found = locatedCards(table).filter((f) => nameOf(f.instance) === name && pick(f));
  const last = found[found.length - 1];
  return last ? { id: last.instance.id, name } : { name };
}

// The cards of a list of names (#2626): a name repeated m times takes the last m cards of that name, the k-th repeat the
// k-th of them in the table's order, so two copies in one op name two cards. A single name takes the last, as namedCard.
export function namedCards(table: TableState, cardNames: string[], pick: (f: Located) => boolean): GameEventCard[] {
  const counts = new Map<string, number>();
  for (const n of cardNames) counts.set(n, (counts.get(n) ?? 0) + 1);
  const taken = new Map<string, number>();
  return cardNames.map((name) => {
    const k = taken.get(name) ?? 0;
    taken.set(name, k + 1);
    const found = locatedCards(table).filter((f) => nameOf(f.instance) === name && pick(f));
    const card = found.slice(-(counts.get(name) ?? 1))[k];
    return card ? { id: card.instance.id, name } : { name };
  });
}

// The card `name` among `cards`, the last such card, with its instance id; by name alone where they no longer hold it.
export function heldCard(cards: CardInstance[], name: string): GameEventCard {
  const found = cards.filter((c) => nameOf(c) === name);
  const last = found[found.length - 1];
  return last ? { id: last.id, name } : { name };
}

export const onTable = (f: Located): boolean => f.place === 'awayTeam' || f.place === 'crew' || f.place === 'shipRow';

export const names = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);

/**
 * The `stopped` of the cards a player's action stopped, by name, not by a dilemma: a stop of the player's, a cost's, and
 * the end of a combat or an engagement (#2649). One builder, so that a family which gives another family's event builds
 * it as that family does.
 */
export const stoppedByPlayer = (table: TableState, cards: string[]): GameEvent[] =>
  cards.length ? [{ kind: 'stopped', cards: namedCards(table, cards, onTable), byDilemma: false }] : [];

// A stop while an attempt is in progress names it (#2643): the table after the entry still holds the attempt, which the
// end of the attempt has cleared before its fail's stop. A kill names it too (#2866, #2882): the personnel a
// dilemma killed stood in that group. A play names it too (#2950): K'rad's "When you play an interrupt, if this
// personnel is attempting a mission". The loop stamps every module's events with it, and the frozen migration of
// `savedTargetMigration.ts` its own, so a module gives its events unstamped.
export function withAttemptInProgress(table: TableState, events: GameEvent[]): GameEvent[] {
  const { attempt } = table;
  if (!attempt) return events;
  const at = { missionIndex: attempt.missionIndex, ...(attempt.shipId ? { shipId: attempt.shipId } : {}) };
  return events.map((e) => (e.kind === 'stopped' || e.kind === 'killed' || e.kind === 'played' ? { ...e, attempt: at } : e));
}
