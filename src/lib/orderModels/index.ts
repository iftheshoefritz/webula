// The order models of the practice table (#1866): what the table automates of an "Order - …" clause, an action
// the player takes in the orders segment from a card of theirs on the table, or from an interrupt in the hand (#2402):
// "You may execute only one order at a time. This includes playing interrupts" (Rulebook v4, 2. Execute Orders, p. 10). One row per order, by whole title
// (`cardTitleOf`), so a card with several orders (Optimism) has a row for each one modelled, `index` its place
// among the card's orders. A row is the order's text, a cost (what the text puts before "to"), a condition, a
// limit and a list of effect steps (`src/lib/effectSteps.ts`, #1863).
//
// The cost is a list of cost steps (`src/lib/costSteps.ts`, #2296), the verbs of the shared vocabulary, paid in their
// order before the steps; the empty list for "Order - Place a card from hand on the bottom of your deck.". An attempt
// ability's row (`src/lib/attemptAbilities/`) and a trigger row's use cost (`TriggerRow.useCost`, #2341) are of this
// same type, paid the same way (`costStepsPaid`); only the record each writes differs.
//
// Next, for the orders still in the backlog: Borg Queen's Vessel Borg Flagship counts "Persistent dilemmas you own
// beneath an opponent's missions", and the bot has no missions, so its count is always 0 (#2026): it stays unmodelled.
//
// The condition is shown and never enforced; an `offeredWhile` (#2857) is enforced. An order with a `limit` (#1834) is not offered again that turn once
// used that many times.
//
// It imports no React and no reducer.

import { cardTitleOf } from '../cardTitle';
import type { Cost } from '../costSteps';
import { indexOf } from '../cards';
import { EffectStage, Instruction, stagesOf } from '../effectSteps';
import type { PlayCondition } from '../playModels';
import type { Condition } from '../tableView';
import { UseLimit } from '../useLimit';

/** An order: the card's title, its place among the card's orders, its text, cost, condition, limit and steps. */
export interface OrderModel {
  /** The title of the card, `cardTitleOf` of its name, the key of the registry. */
  title: string;
  /** Which "Order - " clause of the card's text this is, from 0. */
  index: number;
  /** The order's text, for the panel, without "Order - ". */
  text: string;
  cost: Cost;
  condition?: PlayCondition;
  /** "You may do this only once each turn": at most `times` uses each turn (#1834). */
  limit?: UseLimit;
  steps: Instruction[];
  /**
   * The order acts on an opponent's dilemma pile (#2026, Krim, Joachim): offered only in a bot game, where the table's
   * dilemma pile is the bot's. A game of one player has no opponent, so the order is not offered there. Unlike
   * `condition`, this is enforced.
   */
  needsOpponentDilemmaPile?: true;
  /**
   * The order acts on the player's own dilemma pile (#2553, Optimism's "Shuffle your dilemma pile."): never offered in a
   * bot game, where the table's dilemma pile is the bot's, as Temporal Delineation's trigger excludes the bot's draw
   * (`event.bot !== true`, `cards/bg/temporal-delineation.ts`). Unlike `condition`, this is enforced.
   */
  needsOwnDilemmaPile?: true;
  /**
   * An interrupt's order (#2402): its use plays the interrupt from the hand and removes it from the game, "Remove this
   * interrupt from the game." (Homeward Bound), instead of the discard pile. Glossary › remove from the game (p. 19):
   * "do not place it in any discard pile".
   */
  removeFromGame?: true;
  /**
   * An interrupt's order whose use places the interrupt on the bottom of the draw deck instead of the discard pile
   * (#2689), "Place this interrupt on the bottom of your deck." (Warrior's Resolve), as `removeFromGame` removes it.
   */
  toDeckBottom?: true;
  /**
   * The order is offered only while this holds at the mission the card is or stands at (#2857, Genesis Planet's "If this
   * mission is complete"). Unlike `condition`, this is enforced.
   */
  offeredWhile?: Condition;
}

/**
 * The order models: the `order` abilities of the card definitions (#1998), each `index` its place among the card's
 * "Order - " clauses. Read by the cards on the table: order across titles does not matter.
 */
export const ORDER_MODELS: OrderModel[] = [...indexOf('order')];

const BY_TITLE = new Map<string, OrderModel[]>();
for (const m of ORDER_MODELS) {
  const key = m.title.toLowerCase();
  BY_TITLE.set(key, [...(BY_TITLE.get(key) ?? []), m]);
}

/** The orders of a card, by its name or title, in the order of its text. */
export const orderModelsOf = (name: string): OrderModel[] => BY_TITLE.get(cardTitleOf(name).toLowerCase()) ?? [];

/** The order `index` of a card, or undefined. */
export const orderModelOf = (name: string, index: number): OrderModel | undefined => orderModelsOf(name).find((m) => m.index === index);

/** The stages of an order's steps, with the options its `chooseOne` steps picked so far (#2018). */
export const orderStagesOf = (model: OrderModel, choices: number[] = []): EffectStage[] => stagesOf(model.steps, choices);
