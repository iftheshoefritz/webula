// The abilities of the trigger rows and of the attempt abilities (#1999): an action that wraps one row, so a
// templated card stays one call. A leaf, as `model.ts` is (it says why): it imports the row types, never a registry.

import type { AttemptAbility, AttemptAbilityWindow } from '../attemptAbilities';
import type { AmountQuantity } from '../modifiers/model';
import type { TriggerRow } from '../triggers/model';
import type { AbilityInput, Opener, ResponseKind } from './model';

/**
 * The trigger `row`, of the clause its text quotes, opened by `opens`. A `when` is a response of the type `response`,
 * none by default, mandatory when the row has no "may"; its limit is the row's. A "prevent" response (#2082) is
 * `'prevent'`: "There are two special types of response actions, cost modifiers and "prevent" response actions"
 * (Glossary › actions › Response actions, p. 15).
 */
export const triggered = (opens: Opener, row: Omit<TriggerRow, 'title'>, response: Exclude<ResponseKind, 'costModifier'> = 'other'): AbilityInput => ({
  clause: row.text,
  is: 'action',
  opens,
  ...('when' in opens ? { response, ...(row.may ? {} : { mandatory: true }) } : {}),
  ...(row.limit ? { limit: row.limit } : {}),
  model: { concern: 'trigger', row },
});

const WHILE_OF: Record<AttemptAbilityWindow, Opener> = {
  attempting: { while: 'selfAttempting', during: 'attemptingMission' },
  facingDilemma: { while: 'personnelFacing', during: 'facingDilemma' },
};

/**
 * The attempt ability `row`, of the clause its text quotes, opened during its window. An interrupt of the hand (#2401)
 * opens on "your personnel is attempting a mission", a span the Glossary times by 3.h and 5.a (`personnelAttempting`).
 */
export const usedInAttempt = (row: Omit<AttemptAbility, 'title' | 'index'>): AbilityInput => ({
  clause: row.text,
  is: 'action',
  opens: row.source === 'hand' ? { while: 'personnelAttempting', during: 'attemptingMission' } : WHILE_OF[row.window ?? 'attempting'],
  ...(row.limit ? { limit: row.limit } : {}),
  model: { concern: 'attemptAbility', row },
});

/** "Attributes +n": the three personnel attributes alike. */
export const PERSONNEL_PLUS = (n: number): Partial<Record<AmountQuantity, number>> => ({ integrity: n, cunning: n, strength: n });
