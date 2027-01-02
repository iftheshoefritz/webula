// The game half of the family `personnelRemoved` (#3297, batch 4 of #3184): its readers of the log. The data half, the
// shapes, the specs and the filters, is `src/lib/triggers/events/personnelRemoved.ts`. A new fact on an event changes the
// shape there and the reader here. No trigger's cost reads a group of these kinds, so the module has no `costGroup`.
//
// `stoppedEventsOf` gives `stopped` and `unstopped` in the order of the records, so it stays whole. The builders of a
// cost's kill and of a prevent's stop or kill instead are exported: the facing of a dilemma (`dilemmaFacing.ts`) calls
// them too. In `orderUsed` and `triggerUsed` the cost and the instead came before the effect, so their events are
// `beforeRecords`. The stop of a player's action is the contract's `stoppedByPlayer`, which combat's end uses too.

import type { GameEvent, GameEventOf } from '../../../../../lib/triggers/model';
import { costRecordStopped, type PlayEffectRecord, type RecordEntry } from '../record/entries';
import type { TableState } from '../../tableReducer';
import { namedCards, names, onTable, stoppedByPlayer, type GameEventModule } from './shared';

/**
 * The stops and unstops of an effect's records (#2315, #2347): one `stopped` for each record of the verb stop
 * (`game/instructions/stop.ts`), not by a dilemma, as a player's stop gives it (`stoppedByPlayer`); one `unstopped` for each record
 * of the verb unstop, each personnel found on the table. A record that stopped or unstopped no one, or skipped, gives
 * none.
 */
export function stoppedEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    if (s.step === 'stopUsers') return stoppedByPlayer(table, names(s.cards));
    const cards = s.step === 'unstop' ? names(s.cards) : [];
    return cards.length ? [{ kind: 'unstopped', cards: namedCards(table, cards, onTable) }] : [];
  });
}

// The kill of a cost of the player's own personnel, of a trigger (#2397, Bridge Officer's Test) or an order (#2618, Left
// with No Choice): the verb kill's event, by the player, not by the dilemma.
export const costKills = (table: TableState, killed: unknown): GameEvent[] =>
  names(killed).length ? [{ kind: 'killed', cards: namedCards(table, names(killed), (f) => f.place === 'discard'), byDilemma: false }] : [];

// The personnel a prevent stopped in the prevented action's place (#2083, Escape): the card's stop, not the dilemma's.
export const insteadStopped = (prevented: { cards?: unknown; instead?: unknown } | undefined): string[] =>
  prevented?.instead === 'stop' ? names(prevented.cards) : [];

// The personnel a prevent killed in the prevented action's place (#2617, Twist of Fate): the card's kill, not the dilemma's.
export const insteadKilled = (prevented: { instead?: unknown; killedInstead?: unknown } | undefined): string[] =>
  prevented?.instead === 'killRandomPresent' ? names(prevented.killedInstead) : [];

// The kills of a bot dilemma's end-of-turn clause (#2191, Nanite Attack), by that dilemma, its offer's source.
export function placedDilemmaKills(table: TableState, entry: Extract<RecordEntry, { kind: 'triggerUsed' }>): GameEvent[] {
  const killed = names(entry.placedDilemma?.killed);
  if (!killed.length) return [];
  const dilemma = typeof entry.target?.source === 'string' ? { dilemma: { id: entry.target.source, name: String(entry.card ?? '') } } : {};
  return [{ kind: 'killed', cards: namedCards(table, killed, (f) => f.place === 'discard'), byDilemma: true, ...dilemma }];
}

// The stops and kills of an order's or a trigger's cost, and of a prevent's instead (#2083, #2617), before the effect's
// records: cost kill, then the stop of the cost or the instead, then the kill of the instead.
function beforeRecordsOf(entry: RecordEntry, table: TableState): GameEvent[] {
  switch (entry.kind) {
    case 'orderUsed':
      return [...costKills(table, entry.cost?.killedPersonnel), ...stoppedByPlayer(table, costRecordStopped(entry.cost))];
    case 'triggerUsed':
      return [
        ...costKills(table, entry.cost?.killedPersonnel),
        ...stoppedByPlayer(table, insteadStopped(entry.prevented)),
        ...costKills(table, insteadKilled(entry.prevented)),
      ];
    default:
      return [];
  }
}

// The stops and kills of the entry itself. The registry lists the module after the completion and the reveal, so a
// completion's kills follow the completion, and a reveal's stops the reveal, and the step of the entry stays theirs
// (`stepOfEvents`).
function personnelRemovedEventsOf(entry: RecordEntry, table: TableState): GameEvent[] {
  switch (entry.kind) {
    case 'stopped':
      return entry.stopped === true ? stoppedByPlayer(table, names(entry.cards)) : [];
    case 'counterLimit':
      return stoppedByPlayer(table, names(entry.stopped));
    case 'chargeCorrected':
      return entry.used?.effect === 'stop' && typeof entry.used.name === 'string'
        ? [{ kind: 'stopped' as const, cards: [{ id: entry.used.id, name: entry.used.name }], byDilemma: false }]
        : [];
    case 'missionCompleted': {
      // Ba'ku Planet (#1909): the personnel its completion killed, after the completion.
      const killed = entry.completed === true ? names(entry.effect?.killed) : [];
      return killed.length ? [{ kind: 'killed', cards: namedCards(table, killed, (f) => f.place === 'discard'), byDilemma: false }] : [];
    }
    case 'flip':
      // The stops of the placed dilemmas' 3.g hooks the reveal applied (#2185), each by the placed dilemma.
      return (Array.isArray(entry.hooks) ? entry.hooks : []).flatMap((h) => {
        const cards = names(h?.cards);
        return cards.length && typeof h.by === 'string'
          ? [{ kind: 'stopped' as const, cards: namedCards(table, cards, onTable), byDilemma: true, dilemma: { name: h.by } }]
          : [];
      });
    case 'attemptAbilityUsed':
    case 'attemptAbilityEffect':
      // The kill of its cost (#2841, Lyndsay Ballard Back From the Dead), after the others for an older save's records.
      return costKills(table, entry.cost?.killedPersonnel);
    case 'triggerUsed':
      return placedDilemmaKills(table, entry);
    default:
      return [];
  }
}

export const personnelRemovedModule: GameEventModule<GameEventOf<'stopped' | 'killed' | 'brigged' | 'commandLost' | 'unstopped'>> = {
  beforeRecords: beforeRecordsOf,
  fromEntry: (entry, table) => personnelRemovedEventsOf(entry, table),
  fromRecord: (table, effect) => stoppedEventsOf(table, effect),
};
