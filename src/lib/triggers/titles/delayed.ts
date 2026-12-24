// The delayed triggers (#1835): "If you do this, he is killed at the end of this turn." An attempt ability's use
// (`src/lib/attemptAbilities`) sets one up in its log entry; the row waits for the discard segment of that turn, the
// end of the turn (#1946), and is offered only when an `attemptAbilityUsed` entry of its card's ability `afterAbility`
// earlier in the turn set it up (`pendingTriggersOf`). The offer stands through the discard segment, and the turn
// still ends with it unused. Its use kills the card, still stopped if it was: it goes to the discard pile.
//
// The row is in the definition of its card, next to the attempt ability (#1999); `attemptAbilities.test.ts` checks
// that each ability with `killAtEndOfTurn` has one.

import { triggered } from '../../cards/actionAbilities';
import type { AbilityInput } from '../../cards/model';
import { triggerRow } from '../model';

/**
 * The kill at the end of the turn that the card's attempt ability `afterAbility` sets up; `text` is the card's sentence,
 * for a card that writes "she" (Lal Beloved) or "If you do, …" (Michael Eddington Loyal Leader, #2963).
 */
export const killedAtEndOfTurn = (afterAbility: number, text = 'If you do this, he is killed at the end of this turn.'): AbilityInput =>
  triggered(
    { when: 'turn.end' },
    {
      ...triggerRow(text, 'table', { kind: 'turnEnding' }, [], {
        useCost: [{ kind: 'kill', of: { kind: 'thisCard' } }],
      }),
      afterAbility,
    },
  );
