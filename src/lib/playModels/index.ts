// The "when you play" models of the practice table (#1800): what the table automates of the text of a
// personnel or a ship that acts when the player plays it, "When you play this personnel, …". One model per
// title, by whole title (`cardTitleOf`), in the style of the resolve models of events
// (`src/lib/resolveModels/`). A model is its text, a condition, and a list of effect steps (#1863,
// `src/lib/effectSteps.ts`), each with whether it is a "may":
// - Enabran Tain "Retired" Spymaster: `[drawUpTo(7), discardFromHand(2)]`.
// - Leeta Rebel Supporter and the others whose whole clause is "discard a card from hand" (#1808):
//   `[discardFromHand(1)]`, no "may".
// - The examines of #1809 (Requisitions Drone, Lenara Kahn, Keiko O'Brien, Harry Kim, Sobi): `[examine(4, …)]`.
// - The downloads of #1810 (Opaka Kai of Bajor, Jean-Luc Picard Vintner and the plain "you may download <a
//   test>" texts): `[download(test, to hand), shuffle]`.
// - The downloads to a place of #1811: aboard a [Dom] ship the player picks (Gelnon), played aboard the played
//   ship at cost −4 (U.S.S. Enterprise Where She Belongs), or on top of the draw deck (Reconnaissance Drone).
// - The scores of #1812 (Annexation Drone, DaiMon Solok, Opaka, Kira Taban): `[score(5)]`.
// A personnel or a ship with no model plays as before.
//
// It imports no React and no reducer: a condition is a shared condition of the table view (`src/lib/tableView.ts`,
// #1877), read over the facts of the cost models (`CostFacts`) through `costFactsSource`.

import { cardTitleOf } from '../cardTitle';
import { indexOf } from '../cards';
import type { CostFacts } from '../costModels/model';
import { costFactsSource } from '../costModels/factsSource';
import { Instruction, EffectStage, PlayedAt, stagesOf } from '../effectSteps';
import { Condition } from '../tableView';

/** A condition the table cannot read, such as one of the opponent's: shown as not checked. */
export interface UncheckedCondition {
  kind: 'unchecked';
  /** What the check needs, "needs the opponent's score". */
  needs: string;
  text: string;
}

/**
 * A condition of the table (#1812, #1877): a shared condition of the table view, which reads the view or the
 * facts and the played card's place, "you command three [Fer] personnel".
 */
export interface TableCondition extends Condition {
  kind: 'table';
}

export type PlayCondition = UncheckedCondition | TableCondition;

/** The facts a condition reads: the missions always, the rest of `CostFacts` where the page has them. */
export type PlayConditionFacts = Pick<CostFacts, 'missions'> & Partial<CostFacts>;

/** A "when you play" model: the title, the effect's text, a condition, and the steps of the effect, in order. */
export interface PlayModel {
  /** The title of the card, `cardTitleOf` of its name, the key of the registry. */
  title: string;
  /** The effect's text, for the panel. */
  text: string;
  condition?: PlayCondition;
  steps: Instruction[];
  /** Whether the play's cost choice ignores this ability (#1811): "You may play this ship at cost -4 to ignore its next ability." */
  ignoredByCostChoice?: true;
  /**
   * Whether the effect is what the play's cost choice buys (#3089): "You may play this personnel at cost +3 to download two
   * cards." With the choice not taken, or taken back, the play has no pending effect.
   */
  onlyWithCostChoice?: true;
  /**
   * Whether `condition` decides the effect (#3111): it is read once, as the card is played, and when it does not hold the
   * play has no pending effect. Without this the condition is a hint, read live, and the player may still take the steps.
   */
  conditionAtPlay?: true;
  /**
   * How the table shows the steps, as `ResolveModel`'s `prompt` (#2463): `'inPlace'` puts the draws on the prompt bar,
   * and the download and the exchange's table side in the carousel. The hand-arc steps are on the prompt bar for every
   * row (#3160).
   */
  prompt?: 'inPlace';
  /**
   * A bot game only (#2841), as an order's `needsOpponentDilemmaPile`: the effect reads "an opponent's dilemma pile",
   * which is the table's pile only when the bot is the opponent. In another game the play has no pending effect.
   */
  needsOpponentDilemmaPile?: true;
}

/**
 * The "when you play" models: the `play` abilities of the card definitions of `src/lib/cards/` (#1998), whose rows
 * the builders of `rows.ts` write. Read by title, one model per title: order does not matter.
 */
export const PLAY_MODELS: PlayModel[] = [...indexOf('play')];

const BY_TITLE = new Map(PLAY_MODELS.map((m) => [m.title.toLowerCase(), m]));

/** The "when you play" model of the card named `name`, by its title, or undefined. */
export const playModelOf = (name: string): PlayModel | undefined => BY_TITLE.get(cardTitleOf(name).toLowerCase());

/**
 * The stages of a model, in order (#1863): each the step the player acts on and the automatic steps after it, with the
 * options its `chooseOne` stages picked (#2849, The Doctor Emergency Command Hologram's "choose one - …"), as an order's
 * (`orderStagesOf`): a choice not made yet ends the stages.
 */
export const playStagesOf = (model: PlayModel, choices: number[] = []): EffectStage[] => stagesOf(model.steps, choices);

export type PlayConditionStatus = 'met' | 'notMet' | 'unchecked';

export interface PlayConditionState {
  status: PlayConditionStatus;
  /** The condition's words, "each of your non-headquarters missions requires Intelligence". */
  text: string;
}

/**
 * Whether the model's condition holds on the facts of the table, or null for a model with none. An "at this
 * mission" condition reads the personnel of the slot the card stands at, not the card itself; with no slot it
 * is not met.
 */
export function playConditionOf(
  model: Pick<PlayModel, 'condition'>,
  facts: PlayConditionFacts,
  at: PlayedAt = {},
): PlayConditionState | null {
  const condition = model.condition;
  if (!condition) return null;
  if (condition.kind === 'unchecked') return { status: 'unchecked', text: condition.text };
  // The facts of a test may leave out the lists a source reads as present: none commanded, an empty core.
  const source = costFactsSource({ commanded: [], core: [], hand: [], ...facts });
  return { status: condition.holds(source, at) ? 'met' : 'notMet', text: condition.text(source, at) };
}

/** "Condition met: …", "Condition not met: …" or "Condition not checked: …". */
export function playConditionLine(model: Pick<PlayModel, 'condition'>, state: PlayConditionState): string {
  if (state.status === 'met') return `Condition met: ${state.text}`;
  if (state.status === 'notMet') return `Condition not met: ${state.text}`;
  const needs = model.condition?.kind === 'unchecked' ? model.condition.needs : 'the table cannot read it';
  return `Condition not checked: ${needs}`;
}

/**
 * The condition line of the resolving panel (#3261): `shown` is the status alone, "Condition met" or "Condition not
 * met", since the card image beside it prints the condition's words; an unchecked one keeps the reason the table cannot
 * read it, which the card does not say. `label`, the full `playConditionLine`, is the line's accessible name.
 */
export interface PlayConditionView {
  shown: string;
  label: string;
}

export function playConditionView(model: Pick<PlayModel, 'condition'>, state: PlayConditionState): PlayConditionView {
  const label = playConditionLine(model, state);
  if (state.status === 'met') return { shown: 'Condition met', label };
  if (state.status === 'notMet') return { shown: 'Condition not met', label };
  return { shown: label, label };
}

export type { PlayedAt } from '../effectSteps';
export { downloadTakes, examineTakes, examineTakeMax, examineTakeMin, examineCount } from '../effectSteps';
