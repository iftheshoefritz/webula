// The dilemma being faced, on its own so that `tableView.ts` reads it without a load of the reducer (#2824): the reducer
// loads the drag library, which the tests of the components mock in part.
import type { CardInstance, TableState } from './tableReducer';

// The face-up top card of the stack of an attempt in `'face'`, in a deck game or a bot game, or undefined.
export function faceUpTopOf(table: TableState): CardInstance | undefined {
  const top = table.dilemmaStack[0];
  return table.attempt?.phase === 'face' && top?.face === 'up' ? top : undefined;
}

// The dilemma being faced (#1956), or undefined: the face-up top card of the stack in `'face'`, in a bot game while
// its reveal snapshot is not `resolved`. It stops being faced when it leaves the top of the stack (a `resolveDilemma`,
// a move by hand, `endAttempt`), turns face down, or the attempt goes back to `'choose'`. The `facingDilemma` window
// of the attempt abilities and the end of a change keyed to a dilemma both read it.
export function facedDilemmaOf(table: TableState): CardInstance | undefined {
  const top = faceUpTopOf(table);
  if (!top) return undefined;
  const snapshot = table.attempt!.revealSnapshot;
  if (table.attempt!.botDraw !== undefined && snapshot?.dilemmaId === top.id && snapshot.resolved) return undefined;
  return top;
}
