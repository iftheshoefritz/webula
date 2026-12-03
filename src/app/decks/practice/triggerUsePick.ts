// The picks of a trigger's use on the page (#2093, part A2 of #2008): the hand cards of a `discardFromHand` use cost,
// only those that pass its test (`discardableFromHand`), or the personnel of a `stopPersonnelAboard` one (#2153), then, for a `preventsOne` prevent whose action holds more than
// one personnel it may prevent for (`preventableSubjectsOf`), that personnel. The page shows each pick as the
// `'orderCost'` step of the attempt abilities' cost, in a `ResolvingPanel` of the offer's source, and dispatches
// `useTrigger` with `ids` and `subject` after the last. Page state, not saved.

import { discardableFromHand } from '../../../lib/effectSteps';
import type { GameAction, TriggerTarget } from './gameLog';
import type { ResolveStep } from './ResolvingPanel';
import { findInstanceAnywhere, type CardInstance, type TableState } from './tableReducer';
import { preventableSubjectsOf, stopAboardCandidatesOf, type TriggerOffer } from './triggers';

/** The picks made so far of the offer at `target`: the discarded cards, once picked. */
export interface TriggerUsePick {
  target: TriggerTarget;
  ids?: string[];
}

// The personnel a `preventsOne` offer asks the player to choose among: none when the action holds one or none.
const subjectsToPick = (offer: TriggerOffer, table: TableState): string[] => {
  if (!offer.row.preventsOne) return [];
  const subjects = preventableSubjectsOf(offer, table);
  return subjects.length > 1 ? subjects : [];
};

/** Whether taking `offer` asks for a pick before the use: a discard from hand, or a personnel to prevent for. */
export const triggerUseNeedsPick = (offer: TriggerOffer, table: TableState): boolean =>
  offer.row.useCost?.kind === 'discardFromHand' || offer.row.useCost?.kind === 'stopPersonnelAboard' || subjectsToPick(offer, table).length > 0;

/**
 * The step of the next pick of `pick` for `offer`, or undefined when none is left. `onPick` records a pick that has
 * another after it; `onUse` gets the `useTrigger` action after the last.
 */
export function triggerUseStepOf(
  offer: TriggerOffer,
  table: TableState,
  pick: TriggerUsePick,
  onPick: (pick: TriggerUsePick) => void,
  onUse: (action: Extract<GameAction, { type: 'useTrigger' }>) => void,
): Extract<ResolveStep, { step: 'orderCost' }> | undefined {
  const cost = offer.row.useCost;
  const subjects = subjectsToPick(offer, table);
  const finish = (ids: string[] | undefined, subject?: string) =>
    onUse({ type: 'useTrigger', target: offer.target, ...(ids ? { ids } : {}), ...(subject !== undefined ? { subject } : {}) });
  if (cost?.kind === 'discardFromHand' && pick.ids === undefined) {
    const n = cost.count;
    return {
      step: 'orderCost',
      task: `Discard ${n === 1 ? 'a card' : `${n} cards`} from your hand to use ${offer.name}`,
      action: 'Discard',
      count: n,
      cards: discardableFromHand(cost, table.hand),
      onPay: (ids) => (subjects.length ? onPick({ ...pick, ids }) : finish(ids)),
    };
  }
  // Donatu Corridor Cargo Haul (#2153): one personnel aboard the moved ship, as the order cost `stopPersonnel` picks it.
  if (cost?.kind === 'stopPersonnelAboard' && pick.ids === undefined) {
    return {
      step: 'orderCost',
      task: `Stop ${cost.text} to use ${offer.name}`,
      action: 'Stop',
      count: 1,
      cards: stopAboardCandidatesOf(offer, table),
      onPay: (ids) => finish(ids),
    };
  }
  if (!subjects.length) return undefined;
  return {
    step: 'orderCost',
    task: 'Choose the personnel to prevent that for',
    action: 'Prevent',
    count: 1,
    cards: subjects.flatMap((id): CardInstance[] => {
      const found = findInstanceAnywhere(table, id);
      return found ? [found.instance] : [];
    }),
    onPay: ([subject]) => finish(pick.ids, subject),
  };
}
