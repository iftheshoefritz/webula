// The state effects (#3099): a continuous ability "While <condition>, <steps>" whose steps move a card, Kes Curious
// Ocampa's "While you command a completed planet mission, place this personnel in her owner's discard pile." It is no
// response: "They may also create a continuous effect with or without a condition." (Glossary › abilities, p. 15), and
// "Continuous effects are simply in effect and are not actions." (Glossary › attempting missions, 3.i, p. 16). So it
// opens no response window, makes no offer and cannot be declined. The rows are in the card definitions
// (`src/lib/cards/`); the practice table's reducer runs them after each action that makes the condition start to hold
// (`withStateEffects`, `game/stateEffects.ts`).

import { cardTitleOf } from './cardTitle';
import { indexOf } from './cards';
import type { Instruction } from './effectSteps';
import type { Condition } from './tableView';

export interface StateEffectRow {
  title: string;
  /** Read with `at.id`, the card's own id, on the table after an action. */
  condition: Condition;
  /** Steps that need no input of the player (`runsWithNoInput`): the effect never opens a panel or waits. */
  steps: Instruction[];
}

/**
 * Whether a step of a state effect runs with no input of the player: the place of the selected cards into the discard
 * pile, "place this personnel in her owner's discard pile", and the removal of the effect's own card from the game
 * (#3277), Hijacked Prototype's "remove this event from the game", wherever the card is. Widen it, with the reducer's
 * test, when a card needs another step.
 */
export const runsWithNoInput = (step: Instruction): boolean =>
  (step.kind === 'place' && step.of.kind === 'selected' && step.to.kind === 'discardPile') ||
  (step.kind === 'removeFromGame' && step.of.kind === 'sourceCard');

// Definition order; the reducer runs the rows of the cards in play in the order of the table.
export const STATE_EFFECT_ROWS: readonly StateEffectRow[] = indexOf('stateEffect');

const BY_TITLE = new Map<string, StateEffectRow[]>();
for (const row of STATE_EFFECT_ROWS) {
  const key = cardTitleOf(row.title).toLowerCase();
  BY_TITLE.set(key, [...(BY_TITLE.get(key) ?? []), row]);
}

/** The state effects of a card, by its name or whole title, in any case. */
export const stateEffectRowsOf = (name: string): readonly StateEffectRow[] => BY_TITLE.get(cardTitleOf(name).toLowerCase()) ?? [];
