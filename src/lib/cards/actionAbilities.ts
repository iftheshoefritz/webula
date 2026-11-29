// The abilities of the trigger rows and of the attempt abilities (#1999): an action that wraps one row, so a
// templated card stays one call. A leaf, as `model.ts` is (it says why): it imports the row types, never a registry.

import type { AttemptAbility, AttemptAbilityWindow } from '../attemptAbilities';
import type { AmountQuantity } from '../modifiers/model';
import type { TriggerRow } from '../triggers/model';
import type { AbilityInput, Opener } from './model';

/**
 * The trigger `row`, of the clause its text quotes, opened by `opens`. A `when` is a response of no special type,
 * mandatory when the row has no "may"; its limit is the row's.
 */
export const triggered = (opens: Opener, row: Omit<TriggerRow, 'title'>): AbilityInput => ({
  clause: row.text,
  is: 'action',
  opens,
  ...('when' in opens ? { response: 'other' as const, ...(row.may ? {} : { mandatory: true }) } : {}),
  ...(row.limit ? { limit: row.limit } : {}),
  model: { concern: 'trigger', row },
});

const WHILE_OF: Record<AttemptAbilityWindow, Opener> = {
  attempting: { while: 'selfAttempting', during: 'attemptingMission' },
  facingDilemma: { while: 'personnelFacing', during: 'facingDilemma' },
};

/** The attempt ability `row`, of the clause its text quotes, opened during its window. */
export const usedInAttempt = (row: Omit<AttemptAbility, 'title' | 'index'>): AbilityInput => ({
  clause: row.text,
  is: 'action',
  opens: WHILE_OF[row.window ?? 'attempting'],
  ...(row.limit ? { limit: row.limit } : {}),
  model: { concern: 'attemptAbility', row },
});

/** "Attributes +n": the three personnel attributes alike. */
export const PERSONNEL_PLUS = (n: number): Partial<Record<AmountQuantity, number>> => ({ integrity: n, cunning: n, strength: n });
