// The data half of the instruction kind `chooseOne` (#3239, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/chooseOne.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a chooseOne from there as before.
//
// This file imports no value from `effectSteps.ts`, only types.

import type { Instruction } from '../effectSteps';
import type { CostStep } from '../costSteps';
import type { Condition } from '../tableView';
import type { InstructionSpec } from './index';

/** One option of a `chooseOne` instruction (#2018): its words, for the panel and the log, and its instructions. */
export interface ChooseOneOption {
  /** The option as the card writes it, "draw three cards". */
  text: string;
  steps: Exclude<Instruction, ChooseOneInstruction>[];
  /**
   * "if you command {Khan Noonien Singh}, you may shuffle this event into your deck. Otherwise, destroy this event." (#3072,
   * Waken Superior Sleeper): the option is offered only while this holds as the choice comes up (`chooseOnePayable`).
   */
  condition?: Condition;
  /**
   * The cost of the option (#2567), paid when it is chosen, before its instructions: "stop one of your [Fut] personnel to
   * examine …" is a cost and its effect (Glossary › actions › Costs, p. 15). The stop of one of your personnel
   * (`CostStopOf`'s `yourPersonnel`), a reveal of cards of the hand, or (#2865) the kill of the ability's own card. An
   * option is offered only while its cost is payable (`chooseOnePayable`), and a trigger row that leads with such an instruction
   * only while one option is.
   */
  cost?: OptionCost[];
}

/** The cost step an option of a `chooseOne` pays (#2567): stop one of your personnel that passes the test. */
export type StopOneCost = Extract<CostStep, { kind: 'stop' }> & { of: { kind: 'yourPersonnel' } };

/**
 * The cost steps an option of a `chooseOne` may pay: a `StopOneCost`; or (#2865) a reveal of cards of the hand and the
 * kill of the ability's own card, the two branches of Alice 471's "you may reveal three Androids from hand. If you do
 * not, kill this personnel.", one option each, so a hand that cannot pay the reveal leaves the kill alone; or (#2822) a
 * removal of a card of the discard pile from the game, Sha Ka Ree's "unless you remove a ship in your discard pile".
 */
export type OptionCost =
  | StopOneCost
  | (Extract<CostStep, { kind: 'reveal' }> & { of: { kind: 'fromHand' } })
  | (Extract<CostStep, { kind: 'kill' }> & { of: { kind: 'thisCard' } })
  | (Extract<CostStep, { kind: 'remove' }> & { of: { kind: 'fromDiscardPile' } });

/** "choose one: …" (#2018): the player picks one of `options`, and only its instructions run. */
export interface ChooseOneInstruction {
  kind: 'chooseOne';
  options: ChooseOneOption[];
  /** "you may choose one" (#2878, Leonardo da Vinci Renaissance Man): the choice has a Skip, which runs no option. */
  may?: true;
}

export const chooseOne = (...options: ChooseOneOption[]): ChooseOneInstruction => ({ kind: 'chooseOne', options });

// It leads a stage of its own: it waits for the player's input.
export const chooseOneSpec: InstructionSpec<ChooseOneInstruction> = {
  follows: () => false,
};
