import { Condition, commandsEach, commandsEvents, Selection } from '../../tableView';
import { CommandedTraits } from '../model';
import { CostRowSpec, countedCost, own } from '../rows';

// The helpers of the cost models of the cards that cost less while the player commands certain personnel (#1693). The facts are the
// table before the move, so the card being played never counts itself. The conditions are the shared ones
// of `src/lib/tableView.ts` (#1876), read over the facts; "command" counts the unstopped personnel only (#1751).
// Each card's model is its cost ability, in its definition in `src/lib/cards/` (#2001).

export type Test = (p: CommandedTraits) => boolean;

export const both =
  (...tests: Test[]): Test =>
  (p) =>
    tests.every((t) => t(p));
export const species =
  (s: string): Test =>
  (p) =>
    p.species.includes(s);

/** The unstopped personnel the player commands that pass `q`. */
export const commandedPersonnel = (q: Omit<Extract<Selection, { of: 'personnel' }>, 'of' | 'unstopped'> = {}): Selection => ({
  of: 'personnel',
  unstopped: true,
  ...q,
});

/** "Cost −1 for each <what> you command", at most −`limit`: the count of `selection`, while `condition` holds. */
const minusEach = (selection: Selection, condition: Condition, limit?: number): CostRowSpec =>
  own(countedCost(selection, -1, limit === undefined ? undefined : -limit), { condition });

/** "Cost −1 for each <what> personnel you command" (`commandsEach`), the limit, its magnitude, given once. */
export const minusPerCommanded = (selection: Selection, what: string, limit?: number) =>
  minusEach(selection, commandsEach(selection, what, { limit }), limit);

/** "Cost −1 for each <keyword> event you command" (#1749, `commandsEvents`). */
export const minusPerEvent = (keyword: string, what: string) => minusEach({ of: 'events', keyword }, commandsEvents({ keyword, what }));
