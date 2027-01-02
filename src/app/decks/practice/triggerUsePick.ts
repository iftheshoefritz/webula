// The picks of a trigger's use on the page (#2093, part A2 of #2008): the pick of its cost's pick step (#2341), the
// cards of the hand to discard that pass its test, the cards of the hand to place on the source (#2283) or the personnel
// aboard the moved ship to stop (#2153), its candidates read with `triggerCostCandidates`; then, for a `preventsOne`
// prevent whose action holds more than one personnel it may prevent for (`preventableSubjectsOf`), that personnel, or
// for a `preventsUpTo` prevent with more candidates than its count, up to that many (#2083). A discard with options
// (#2152) shows its options as chips, as an order's cost does (#2016), and the pick is of the chosen one. The page shows
// each pick as the `'orderCost'` step of the attempt abilities' cost, in a `ResolvingPanel` of the offer's source, and
// dispatches `useTrigger` with `ids` and `subject` (or `subjects`) after the last. A random step (#2083, #2196) is no
// pick: `withShuffleOrders` rolls it. Page state, not saved.

import { costAnchoredOnSubject, costNeedsPick, costOptionsOf, costPickCount, costStepWords, pickStepsOf } from '../../../lib/costSteps';
import type { GameAction } from './game/state';
import type { TriggerTarget } from './game/record/entries';
import type { ResolveStep } from './ResolvingPanel';
import { namesEventSubject, subjectCountOf } from '../../../lib/triggers';
import { findInstanceAnywhere, type CardInstance, type TableState } from './tableReducer';
import { preventableSubjectsOf, preventStopCostNames, preventStopCostOf, triggerCostCandidates, type TriggerOffer } from './triggers';

/** The picks made so far of the offer at `target`: the discarded cards, once picked. */
export interface TriggerUsePick {
  target: TriggerTarget;
  ids?: string[];
  /** The option of a cost's discard with options, once chosen. */
  option?: number;
  /** The personnel to prevent for, once chosen, when the cost is read from him (#2621, `costAnchoredOnSubject`). */
  subject?: string;
  /** The use of the row's own picks, once made, when the extra discard of `preventStopCostOf` (#3289) follows them. */
  use?: Extract<GameAction, { type: 'useTrigger' }>;
}

// The personnel a prevent for some of them asks the player to choose among: none when they are no more than its count.
const subjectsToPick = (offer: TriggerOffer, table: TableState): string[] => {
  const count = subjectCountOf(offer.row);
  if (!count) return [];
  const subjects = preventableSubjectsOf(offer, table);
  return subjects.length > count ? subjects : [];
};

/** Whether taking `offer` asks for a pick before the use: a pick step of its cost, or a personnel to prevent for. */
export const triggerUseNeedsPick = (offer: TriggerOffer, table: TableState): boolean =>
  preventStopCostOf(offer, table).length > 0 || costNeedsPick(offer.row.useCost ?? []) || subjectsToPick(offer, table).length > 0;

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
  // The extra discard of a prevent of a stop (#3289, `preventStopCostOf`) is picked last, from the cards the picks of
  // the row's own cost left: it takes any card, so a first pick of it could take the only card the row's own discard
  // accepts, and leave that pick with none (Relentless's interrupt). The use carries it as `extraIds`.
  const [extra] = preventStopCostOf(offer, table);
  if (!extra) return ownUseStepOf(offer, table, pick, onPick, onUse);
  const extraStep = (use: Extract<GameAction, { type: 'useTrigger' }>): Extract<ResolveStep, { step: 'orderCost' }> => {
    const taken = [...(use.ids ?? []), ...(use.picks ?? []).flat()];
    const words = costStepWords(extra);
    return {
      step: 'orderCost',
      // It names the dilemma that asks for it, so it does not read as the row's own discard asked twice.
      task: `${words.task} for ${preventStopCostNames(table).join(', ')}, to use ${offer.name}`,
      action: words.action,
      count: costPickCount(extra),
      cards: triggerCostCandidates(offer, table, extra).filter((c) => !taken.includes(c.id)),
      onPay: (extraIds) => onUse({ ...use, extraIds }),
    };
  };
  if (pick.use) return extraStep(pick.use);
  return (
    ownUseStepOf(offer, table, pick, onPick, (use) => onPick({ ...pick, use })) ?? extraStep({ type: 'useTrigger', target: offer.target })
  );
}

// The picks of the row's own cost and of the personnel to prevent for.
function ownUseStepOf(
  offer: TriggerOffer,
  table: TableState,
  pick: TriggerUsePick,
  onPick: (pick: TriggerUsePick) => void,
  onUse: (action: Extract<GameAction, { type: 'useTrigger' }>) => void,
): Extract<ResolveStep, { step: 'orderCost' }> | undefined {
  const step = pickStepsOf(offer.row.useCost ?? [])[0];
  const subjects = subjectsToPick(offer, table);
  // A cost read from the personnel the use is for (#2621, Precautionary Measures' "stop one of your [E] personnel
  // present"): that personnel is named first, and the cost's candidates follow from him. With one, he is the one.
  const anchored = costAnchoredOnSubject(offer.row.useCost ?? []);
  if (anchored && subjects.length && pick.subject === undefined)
    return {
      step: 'orderCost',
      task: 'Choose the personnel to prevent that for',
      action: 'Prevent',
      count: 1,
      cards: subjects.flatMap((id): CardInstance[] => {
        const found = findInstanceAnywhere(table, id);
        return found ? [found.instance] : [];
      }),
      onPay: ([subject]) => onPick({ ...pick, subject }),
    };
  const anchor = anchored ? (pick.subject ?? preventableSubjectsOf(offer, table)[0]) : undefined;
  const finish = (ids: string[] | undefined, subject?: string) =>
    onUse({
      type: 'useTrigger',
      target: offer.target,
      ...(ids ? { ids } : {}),
      ...(subject !== undefined ? { subject } : {}),
      ...(pick.option !== undefined ? { option: pick.option } : {}),
    });
  const options = step ? costOptionsOf(step) : [];
  if (step && options.length && pick.ids === undefined) {
    // The options the hand can pay, the first of them chosen at first.
    const payable = options.flatMap((o, i) => (triggerCostCandidates(offer, table, step, i).length >= o.count ? [i] : []));
    const chosen = pick.option !== undefined && payable.includes(pick.option) ? pick.option : payable[0];
    const option = options[chosen ?? 0];
    // The personnel to prevent for comes next when there is a choice (#2504); the deck top's pick is no card.
    const then = (ids: string[], option: number | undefined) =>
      subjects.length
        ? onPick({ ...pick, ids, option })
        : onUse({ type: 'useTrigger', target: offer.target, ids, ...(option !== undefined ? { option } : {}) });
    const chips = payable.map((i) => ({ text: options[i].text, chosen: i === chosen, onChoose: () => onPick({ ...pick, option: i }) }));
    // The top of the draw deck (#2504): no card is shown or picked, the button discards them unseen; the use's pick is
    // empty (`ids: []`).
    if (option.drawDeckTop)
      return {
        step: 'orderCost',
        task: `Discard ${option.text} to use ${offer.name}`,
        action: 'Discard',
        count: 0,
        cards: [],
        noPick: true,
        options: chips,
        onPay: () => then([], chosen),
      };
    return {
      step: 'orderCost',
      task: `Discard ${option.text} from your hand to use ${offer.name}`,
      action: 'Discard',
      count: option.count,
      cards: triggerCostCandidates(offer, table, step, chosen ?? 0),
      options: chips,
      onPay: (ids) => then(ids, chosen),
    };
  }
  const upTo = offer.row.preventsUpTo;
  if (step?.kind === 'discard' && step.of.kind === 'fromHand' && pick.ids === undefined) {
    const n = step.of.count;
    return {
      step: 'orderCost',
      task: `Discard ${n === 1 ? 'a card' : `${n} cards`} from your hand to use ${offer.name}`,
      action: 'Discard',
      count: n,
      cards: triggerCostCandidates(offer, table, step),
      onPay: (ids) => (subjects.length ? onPick({ ...pick, ids }) : finish(ids)),
    };
  }
  // Straight and Steady (#2283): a card of the hand onto the source.
  if (step?.kind === 'place' && step.of.kind === 'fromHand' && pick.ids === undefined) {
    const n = step.of.count;
    return {
      step: 'orderCost',
      task: `Place ${n === 1 ? 'a card' : `${n} cards`} from your hand on ${offer.name}`,
      action: 'Place',
      count: n,
      cards: triggerCostCandidates(offer, table, step),
      onPay: (ids) => finish(ids),
    };
  }
  // Donatu Corridor Cargo Haul (#2153): one personnel aboard the moved ship, the group of `triggerCostGroupOf`; or
  // present with the personnel the use is for (#2621).
  if (step?.kind === 'stop' && step.of.kind === 'yourPersonnel' && pick.ids === undefined) {
    return {
      step: 'orderCost',
      task: `Stop ${step.of.text} to use ${offer.name}`,
      action: 'Stop',
      count: costPickCount(step),
      cards: triggerCostCandidates(offer, table, step, undefined, anchor),
      onPay: (ids) => finish(ids, pick.subject),
    };
  }
  // Left with No Choice (#2618): one of the player's personnel aboard the named ship.
  if (step?.kind === 'kill' && step.of.kind === 'yourPersonnelAboard' && pick.ids === undefined) {
    return {
      step: 'orderCost',
      ...costStepWords(step),
      count: costPickCount(step),
      cards: triggerCostCandidates(offer, table, step),
      onPay: (ids) => finish(ids),
    };
  }
  // The Order of Things and Immoral Choice (#2617): one of the player's personnel to kill, present with the personnel the
  // use is for or on a planet; Brutal Experiments (#2617): an equipment present with the personnel facing the dilemma
  // to destroy; Doctor Chaotica (#2865): a card on a Holoprogram event to place. Every other pick step of a cost too, so
  // no Use is left with a button that does nothing. A cost not read from that personnel names him after the pick.
  if (step && pick.ids === undefined) {
    const words = costStepWords(step);
    return {
      step: 'orderCost',
      task: `${words.task} to use ${offer.name}`,
      action: words.action,
      count: costPickCount(step),
      cards: triggerCostCandidates(offer, table, step, undefined, anchor),
      onPay: (ids) => (anchored ? finish(ids, pick.subject) : subjects.length ? onPick({ ...pick, ids }) : finish(ids)),
    };
  }
  if (!subjects.length) return undefined;
  const cards = subjects.flatMap((id): CardInstance[] => {
    const found = findInstanceAnywhere(table, id);
    return found ? [found.instance] : [];
  });
  if (upTo) {
    return {
      step: 'orderCost',
      task: `Choose up to ${upTo} personnel to prevent that for`,
      action: 'Prevent',
      count: upTo,
      upTo: true,
      cards,
      onPay: (chosen) => {
        if (chosen.length) onUse({ type: 'useTrigger', target: offer.target, ...(pick.ids ? { ids: pick.ids } : {}), subjects: chosen });
      },
    };
  }
  // A row that acts on the personnel it names (#2600), Are You Brain Dead?!'s "stop that personnel".
  const named = namesEventSubject(offer.row);
  return {
    step: 'orderCost',
    task: named ? `Choose the personnel for ${offer.name}` : 'Choose the personnel to prevent that for',
    action: named ? 'Choose' : 'Prevent',
    count: 1,
    cards,
    onPay: ([subject]) => finish(pick.ids, subject),
  };
}
