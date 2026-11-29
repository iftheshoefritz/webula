// The abilities of the cost registry (#2001): one `CostModel` of `costModels/`, wrapped with its clause and its tags,
// so a card's cost stays one call. A leaf, as `model.ts` is (it says why): the models' helpers come from
// `costModels/titles/` and `costModels/rows.ts`, never from the registry.
//
// A cost the player decides as the card is played ("When you play this …", "You may play this … at cost +3") is an
// action of the cost-related step; any other cost text is continuous, and a "While …" reads its condition in its own
// hook.

import type { CostModel } from '../costModels/model';
import { clauseUseLimit } from '../useLimit';
import type { AbilityInput, Opener } from './model';
import { COST_RELATED } from './missionAbilities';
import { ALWAYS } from './modifierAbilities';

/** A cost model before `defineCard` stamps its title. */
export type CostRowInput = Omit<CostModel, 'title'>;

const limitOf = (clause: string) => {
  const limit = clauseUseLimit(clause);
  return limit ? { limit } : {};
};

/** The cost `row` of the clause `clause`, an action of playing a card, step 3: cost-related actions. */
export const costAction = (clause: string, row: CostRowInput): AbilityInput => ({
  clause,
  is: 'action',
  opens: COST_RELATED,
  response: 'costModifier',
  ...limitOf(clause),
  model: { concern: 'cost', row },
});

/** The cost `row` of the clause `clause`, a continuous effect opened by `opens`. */
export const costRule = (clause: string, row: CostRowInput, opens: Opener = ALWAYS): AbilityInput => ({
  clause,
  is: 'continuous',
  opens,
  ...limitOf(clause),
  model: { concern: 'cost', row },
});
