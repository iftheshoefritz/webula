// The game half of the event kind `shipMoved` (#3257, batch 1 of #3184): its reader of the log and the group a trigger's
// cost reads as present. The data half, the shape, the spec and the filters, is `src/lib/triggers/events/shipMoved.ts`.
// A new fact on the event changes the shape there and the reader here.

import type { GameEvent, GameEventOf, GameEventSegment } from '../../../../../lib/triggers/model';
import { entrySegment, type RecordMove } from '../record/entries';
import { findInstanceAnywhere, type TableState } from '../../tableReducer';
import { tableViewOf } from '../../tableView';
import { atPlace, locatedCards, nameOf, type GameEventModule } from './shared';

/**
 * The moves of ships by the Move a Ship order in a `move` entry (#2153): one `shipMoved` for each ship, after it is at
 * its destination. "This order allows you to move your ship from one mission to another." (Rulebook v4, 2. Execute
 * Orders › Order – Move a Ship, p. 10). The table has no Move button: a drag is the move, so the log tells the order
 * from a fix. A move is the order when it goes from one mission's ship row to another mission's, with the Range it used
 * recorded (`RecordMove.range`), in the orders segment. The same drag in play and draw or in discard is a fix of the
 * table and gives no event, nor does a move of a crew or an away team.
 */
export function shipMovedEvents(table: TableState, move: RecordMove, segment: GameEventSegment): GameEvent[] {
  const { from, to } = move;
  if (segment !== 'orders' || from.kind !== 'shipRow' || to.kind !== 'shipRow' || from.mission === to.mission || !Array.isArray(move.range))
    return [];
  const view = tableViewOf(table);
  const end = (mission: string): GameEventOf<'shipMoved'>['from'] | null => {
    const slot = view.missions.find((m) => !m.empty && m.name === mission);
    return slot ? { missionIndex: slot.index, quadrant: slot.quadrant, headquarters: slot.type === 'h' } : null;
  };
  const left = end(from.mission);
  const reached = end(to.mission);
  if (!left || !reached) return [];
  // Two ships of one name in one move: the first name finds the first such ship at the destination, and so on.
  const seen = new Map<string, number>();
  return move.cards.flatMap((name) => {
    if (!name) return [];
    const nth = seen.get(name) ?? 0;
    seen.set(name, nth + 1);
    const found = locatedCards(table).filter((f) => nameOf(f.instance) === name && atPlace(table, f, to))[nth];
    return [{ kind: 'shipMoved' as const, ship: found ? { id: found.instance.id, name } : { name }, from: left, to: reached }];
  });
}

export const shipMovedModule: GameEventModule<GameEventOf<'shipMoved'>> = {
  // Each move of a `move` entry, in its order. A held play (#2057) has not landed yet, so it moved no ship.
  fromEntry: (entry, table) =>
    entry.kind === 'move' && entry.held !== true && Array.isArray(entry.moves)
      ? entry.moves.flatMap((m) => shipMovedEvents(table, m, entrySegment(entry)))
      : [],
  // The crew of the moved ship (#2153), Donatu Corridor Cargo Haul's "stop one of your Acquisition personnel aboard".
  costGroup: (table, event) => {
    if (!event.ship.id) return undefined;
    const ship = findInstanceAnywhere(table, event.ship.id)?.instance;
    return ship ? (ship.crew ?? []) : undefined;
  },
};
