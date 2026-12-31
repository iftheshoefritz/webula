// The resolve models of the practice table (#1739): what the table automates of the text of an event while
// it resolves in the resolving zone (#1727). One model per title, in the style of the cost registry
// (`src/lib/costModels/`). A model is a list of effect steps (#1863, `src/lib/effectSteps.ts`), each stage of
// which is one step of the resolution, and the event goes to the discard pile after the last:
// - These Are The Voyages and Miracle Working: a free draw, of the cost of one of the player's personnel or of
//   a fixed number, then cards of the hand to the bottom of the draw deck, in the player's order.
// - The "discard a card from hand to draw" events (#1745): `[discardFromHand(1), draw(2)]`, one stage. With an
//   empty hand nothing is discarded and nothing is drawn: the discard is the cost of the draw.
// - Second Edition (#1746): a copy of a personnel the player commands downloaded, the deck shuffled, and a draw
//   when that personnel has an icon, one stage.
// - Vidiian Organ Bank (#1765) and The Crossing (#1826): an exchange.
// An event with no model resolves by hand, as before.
//
// It imports no React and no reducer.

import { cardTitleOf } from '../cardTitle';
import { indexOf } from '../cards';
import { EffectStage, Instruction, stagesOf } from '../effectSteps';

export interface ResolveModel {
  /** The title of the event, `cardTitleOf` of its name, the key of the registry. */
  title: string;
  steps: Instruction[];
  /**
   * How the table shows the steps (#2112): `'inPlace'` resolves the draws in the thin prompt bar, and the download and
   * the exchange's table side in the carousel when it is on, with no panel (`presentationOf`, #1870, #2464); absent,
   * they show in the resolving panel. The steps whose cards are in the hand arc (the bottom, a discard from hand, a
   * discard to draw, the hand side of an exchange) are on the prompt for every row, with or without it (#3160).
   */
  prompt?: 'inPlace';
  /**
   * In a bot game only (#2548, Field Studies' "an opponent's dilemma pile"), where the table's dilemma pile is the bot's,
   * as an order's `needsOpponentDilemmaPile`. In a game by hand the event resolves by hand (`resolveModelOn`).
   */
  needsOpponentDilemmaPile?: true;
}

/** The stages of a resolve model, in order (#1863), with the options its `chooseOne` stages picked so far (#2530). */
export const resolveStagesOf = (model: ResolveModel, choices: number[] = []): EffectStage[] => stagesOf(model.steps, choices);

/** The resolve models: the `resolve` abilities of the card definitions (#1998). Read by title, one model per title. */
export const RESOLVE_MODELS: ResolveModel[] = [...indexOf('resolve')];

const BY_TITLE = new Map(RESOLVE_MODELS.map((m) => [m.title.toLowerCase(), m]));

/** The resolve model of the card named `name`, by its title, or undefined. */
export const resolveModelOf = (name: string): ResolveModel | undefined => BY_TITLE.get(cardTitleOf(name).toLowerCase());

/** The resolve model of the card named `name` on a table with that opponent (#2548): none outside a bot game when it needs one. */
export const resolveModelOn = (name: string, opponent: string | undefined): ResolveModel | undefined => {
  const model = resolveModelOf(name);
  return model?.needsOpponentDilemmaPile && opponent !== 'bot' ? undefined : model;
};
