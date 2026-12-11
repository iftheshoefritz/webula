// The cost steps (#2296, part of #2266): a cost is a list of steps paid before the effect, in their order, all or
// nothing. Each step is a verb of the shared vocabulary, a term of the rulebook, with a selector: discard, destroy,
// stop, place, return and the counter change "lose points" (`score` with negative points). The selectors are the
// effect verbs' (`effectSteps.ts`) where those fit, and the variants only a cost takes: N cards of the hand that pass
// a test, a choice among such options, one of your personnel, a card present, a card of the discard pile.
//
// A cost step is its own union, not an `EffectStep`: an effect step with the same verb takes other selectors (an
// effect's discard of the top of the deck may count the downloaded card's cost), and an effect's interpreter cannot
// run a cost's pick. So no cost step is accepted as an effect.
//
// The costs of today, an order's (`OrderModel.cost`) and an attempt ability's (`AttemptAbility.cost`):
// - `discard` of `fromHand`: N cards of the hand that pass a test, "Discard a [Car] ship from hand".
// - `discard` of `fromHandChoice`: one of several `fromHand` options, each with its own count, test and text, "Discard
//   three non-personnel cards (or two [TN] cards) from hand" (#2016). The player chooses the option, then the cards; an
//   option the hand cannot pay is not offered, and a pick must be all of the chosen option's.
// - `discard` of `drawDeckTop`: the top N cards of the draw deck, top first, with no pick, "discard four cards from
//   the top of your deck" (#2012). It cannot be paid with fewer than N cards: "You cannot play these cards unless you
//   pay all of their costs" (Play and Draw Cards › Paying Costs, p. 8).
// - `destroy` of `thisCard`: the card itself to the discard pile, "Destroy this equipment" (#2013).
// - `stop` of `yourPersonnel`: one of the player's unstopped personnel that passes a test, "Stop one of your [Fer]
//   personnel"; with `present`, only one in the card's own group, "Stop one of your personnel present" (#1960).
// - `stop` of `thisCard`: "stop this personnel" (#2026, Krim Thoughtful Tactician), refused when the card is stopped.
// - `place` of `thisCard`, `fromHand` (never the source), `present` (a card of a type in the source's own group) or
//   `fromDiscardPile`, to `drawDeckBottom` or `onThis` (the ability's own card). Cards from the hand go to the bottom
//   one after another in the order picked, the last picked at the very bottom (#2022). A card placed on this card
//   from outside play is not in play (#1943).
// - `return` of `thisCard`: the card itself to its owner's hand, "return this personnel to his owner's hand" (#2021).
//   The payment records the ship the card was aboard, for a place of `costShip` after it ("that ship", #2347).
// - `score` with negative points: "Lose 5 points" (#2020). It cannot be paid at a score of 0: "If the cost is losing
//   points, you must have points to lose to pay this cost and play the card." (Play and Draw Cards › Paying Costs, p.
//   8). A score from 1 to N−1 pays it and falls to 0.
// "No cost" is the empty list.
//
// Each step is paid on the table the steps before it left (#2012), so a later step never takes a card an earlier one
// moved, and each step that takes a pick keeps its own pick. The payment (`costPaid`, `game/costs.ts`) refuses the
// whole cost when a step cannot be paid or changes nothing. Its record keeps the shape the costs had before the steps
// (`OrderCostRecord`): a one-step cost flat, a list under `parts`, so an old save reads the same.
//
// It imports no React and no reducer.

import type { DestroyOf, DownloadTest, PlaceOf, PlaceTo } from './effectSteps';

/** N cards of the hand that pass `test`, never the ability's own card, "a [Car] ship", "two cards". */
export interface HandPick {
  kind: 'fromHand';
  count: number;
  test?: DownloadTest[];
  text: string;
}

/** One option of a `fromHandChoice` discard (#2016): `count` cards of the hand that pass `test`, "two [TN] cards". */
export interface DiscardOption {
  count: number;
  test?: DownloadTest[];
  text: string;
}

/** What a cost discards: cards of the hand, one option of several, or the top of the draw deck. */
export type CostDiscardOf = HandPick | { kind: 'fromHandChoice'; options: DiscardOption[] } | { kind: 'drawDeckTop'; count: number };

/** Whom a cost stops: the ability's own card, or one of the player's personnel that passes `test`. */
export type CostStopOf = { kind: 'thisCard' } | { kind: 'yourPersonnel'; test: DownloadTest[]; text: string; present?: true };

/** What a cost places: the ability's own card, cards of the hand, a card of a type present, a card of the discard pile. */
export type CostPlaceOf =
  | Extract<PlaceOf, { kind: 'thisCard' }>
  | HandPick
  | { kind: 'present'; types: string[]; text: string }
  | { kind: 'fromDiscardPile'; test: DownloadTest[]; text: string };

/** Where a cost places: the bottom of the draw deck, or on the ability's own card. */
export type CostPlaceTo = { kind: 'drawDeckBottom' } | Extract<PlaceTo, { kind: 'onThis' }>;

/** What a cost returns to its owner's hand: the ability's own card. */
export type CostReturnOf = { kind: 'thisCard' };

export type CostStep =
  | { kind: 'discard'; of: CostDiscardOf }
  | { kind: 'destroy'; of: DestroyOf }
  | { kind: 'stop'; of: CostStopOf }
  | { kind: 'place'; of: CostPlaceOf; to: CostPlaceTo }
  | { kind: 'return'; of: CostReturnOf }
  /** A counter change of the score: a cost only loses points, `points` below 0. */
  | { kind: 'score'; points: number };

/** A cost: its steps, paid in their order; none for no cost. */
export type Cost = CostStep[];

/** Whether the step asks the player for cards: a discard from hand, a personnel to stop, a card to place. */
export const stepNeedsPick = (step: CostStep): boolean =>
  ((step.kind === 'discard' || step.kind === 'place') && step.of.kind !== 'thisCard' && step.of.kind !== 'drawDeckTop') ||
  (step.kind === 'stop' && step.of.kind === 'yourPersonnel');

/** The steps of a cost that ask the player for cards, in the order they are paid. */
export const pickStepsOf = (cost: Cost): CostStep[] => cost.filter(stepNeedsPick);

/** Whether the cost asks the player for cards: whether any of its steps does. */
export const costNeedsPick = (cost: Cost): boolean => pickStepsOf(cost).length > 0;

/** The options of a step (#2016): a `fromHandChoice` discard's, none for any other step. */
export const costOptionsOf = (step: CostStep): DiscardOption[] => (step.kind === 'discard' && step.of.kind === 'fromHandChoice' ? step.of.options : []);

/** How many cards the step's pick takes; for a step with options, the option `option`'s count, 0 with none chosen. */
export function costPickCount(step: CostStep, option?: number): number {
  if (!stepNeedsPick(step)) return 0;
  if ((step.kind === 'discard' || step.kind === 'place') && step.of.kind === 'fromHand') return step.of.count;
  if (step.kind === 'discard' && step.of.kind === 'fromHandChoice') return (option === undefined ? undefined : step.of.options[option])?.count ?? 0;
  return 1;
}

/**
 * The words of the pick of a cost step (#1866): the task and the button. A step with options (#2016) names the chosen
 * option, or every option while none is chosen.
 */
export function costStepWords(step: CostStep, option?: number): { task: string; action: string } {
  if (step.kind === 'discard' && step.of.kind === 'fromHand') {
    const { count, text } = step.of;
    return { task: `Discard ${count === 1 ? text : `${count} × ${text}`} from your hand`, action: 'Discard' };
  }
  if (step.kind === 'discard' && step.of.kind === 'fromHandChoice') {
    const chosen = option === undefined ? undefined : step.of.options[option];
    return { task: `Discard ${chosen ? chosen.text : step.of.options.map((o) => o.text).join(' or ')} from your hand`, action: 'Discard' };
  }
  if (step.kind === 'stop' && step.of.kind === 'yourPersonnel') return { task: `Stop ${step.of.text}`, action: 'Stop' };
  if (step.kind === 'place' && step.of.kind !== 'thisCard') {
    if (step.to.kind === 'onThis') return { task: `Place ${step.of.text} on this card`, action: 'Place' };
    const from = step.of.kind === 'fromHand' ? ' from your hand' : '';
    return { task: `Place ${step.of.text}${from} on the bottom of your draw deck`, action: 'Place on bottom' };
  }
  if (step.kind === 'destroy') return { task: 'Destroy this card', action: 'Destroy' };
  return { task: '', action: 'Use' };
}
