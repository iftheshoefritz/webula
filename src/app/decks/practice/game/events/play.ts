// The game half of the play family (#3296, batch 3 of #3184): its readers of the log. The data half, the shapes, the
// specs and the filters, is `src/lib/triggers/events/play.ts`. A new fact on an event changes the shape there and the
// reader here. No trigger's cost reads a group of these kinds, so the module has no `costGroup`, and no effect record
// gives one, so it has no `fromRecord`.

import type { CostTurnPlay } from '../../../../../lib/costModels/model';
import type { GameEvent, GameEventOf, PlayedPlace } from '../../../../../lib/triggers/model';
import type { RecordEntry, RecordMove, RecordPlace } from '../record/entries';
import { findInstanceAnywhere, tableReducer, type TableState } from '../../tableReducer';
import { turnPlayOf } from '../../costFacts';
import { atPlace, locatedCards, nameOf, type GameEventModule, type Located } from './shared';

// The instance a move logged at `to` by `name`: the one at that place, else none.
function playedInstance(table: TableState, name: string, to: RecordPlace): Located | null {
  return locatedCards(table).find((f) => nameOf(f.instance) === name && atPlace(table, f, to)) ?? null;
}

const isTurnPlay = (play: unknown): play is CostTurnPlay =>
  typeof play === 'object' && play !== null && typeof (play as CostTurnPlay).type === 'string';

// The plays of a move: each card whose cost is a number. A move of an entry from before #1703 has no `plays`.
export function playedEvents(table: TableState, move: RecordMove): GameEvent[] {
  if (!Array.isArray(move.costs)) return [];
  return move.costs.flatMap((cost, c) => {
    const name = move.cards[c];
    if (typeof cost !== 'number' || !name) return [];
    const found = playedInstance(table, name, move.to);
    const traits = move.plays?.[c];
    const place: PlayedPlace = found
      ? (found.place as PlayedPlace)
      : move.to.kind === 'core' || move.to.kind === 'resolving'
        ? move.to.kind
        : 'other';
    return [
      {
        kind: 'played' as const,
        card: found ? { id: found.instance.id, name } : { name },
        type: String(found?.instance.card?.type ?? (isTurnPlay(traits) ? traits.type : '')).toLowerCase(),
        ...(isTurnPlay(traits) ? { traits } : {}),
        place,
        ...(found?.missionIndex !== undefined ? { missionIndex: found.missionIndex } : {}),
        ...(found?.shipId !== undefined ? { shipId: found.shipId } : {}),
      },
    ];
  });
}

/**
 * The pending play of a held `move` entry (#2057, `TableState.heldPlay`): one `aboutToPlay` for each play of its moves,
 * read as `played` reads it on the table the play would leave, "that card enters play at the location specified by the
 * Active Player" (Glossary › playing a card, step 7, p. 18), so a filter reads the same card, type, traits and place.
 * A card a prevent took out of the play is in none of the moves still pending, so its event keeps the name alone; none
 * once the play is no longer pending.
 */
export function aboutToPlayEvents(table: TableState, moves: RecordMove[]): GameEvent[] {
  const held = table.heldPlay;
  if (!held) return [];
  const { heldPlay: _pending, ...unheld } = table;
  const landed = held.moves.reduce<TableState>(tableReducer, unheld);
  return moves.flatMap((m) => playedEvents(landed, m).map((e): GameEvent => (e.kind === 'played' ? { ...e, kind: 'aboutToPlay' } : e)));
}

// The play of an interrupt by its use (#2596, #2520): an order's or a response's, which the entry records as `played`.
// "An interrupt is a card representing an important occurrence, which you destroy (place in your discard pile) after
// you play it." (Types of Cards › Interrupt, p. 5) It is the play's own event, so the rows that hear a play hear it, in
// the resolving zone, where the card is while its window stands. It goes after the entry's other events, so the records
// of an older save keep their addresses. An attempt ability's interrupt gives it too (#2675).
export function interruptPlayedEvents(table: TableState, id: string, name: string): GameEvent[] {
  const card = findInstanceAnywhere(table, id)?.instance.card;
  const traits = turnPlayOf(card);
  return [{ kind: 'played', card: { id, name }, type: traits.type || 'interrupt', traits, place: 'resolving' }];
}

// The plays of one entry: a `move`'s plays, each move's in its order, or its pending plays when it is held; the
// interrupt an order, an attempt ability or a response played from the hand.
function playEventsOf(entry: RecordEntry, table: TableState): GameEvent[] {
  switch (entry.kind) {
    case 'move': {
      const moves = Array.isArray(entry.moves) ? entry.moves : [];
      // A held play (#2057) has not landed yet: its prevents answer it first.
      if (entry.held === true) return aboutToPlayEvents(table, moves);
      return moves.flatMap((m) => playedEvents(table, m));
    }
    case 'orderUsed':
      return entry.played ? interruptPlayedEvents(table, entry.id, entry.card) : [];
    case 'attemptAbilityUsed':
      // The play of an interrupt from the hand by its use (#2675), as an order's or a response's (#2596).
      return entry.played === 'discarded' ? interruptPlayedEvents(table, entry.id, entry.card) : [];
    case 'triggerUsed':
      return entry.cost?.played && typeof entry.target?.source === 'string'
        ? interruptPlayedEvents(table, entry.target.source, String(entry.card ?? ''))
        : [];
    default:
      return [];
  }
}

export const playModule: GameEventModule<GameEventOf<'played' | 'aboutToPlay'>> = {
  fromEntry: (entry, table) => playEventsOf(entry, table),
};
