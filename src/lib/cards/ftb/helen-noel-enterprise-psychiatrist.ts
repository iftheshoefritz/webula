import { defineCard } from '../model';
import { revealCards } from '../../effectSteps';
import { boughtByCost } from '../effectAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Helen Noel Enterprise Psychiatrist', [
  costAction(
    "You may play this personnel at cost +3 to reveal the top four dilemmas of an opponent's dilemma pile and remove each dilemma that has a cost of 1 or more and does not require a skill from the game.",
    mayCostModel(3, 'Remove dilemmas'),
  ),
  // (#3090) In a bot game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is the bot's, "an
  // opponent's dilemma pile". Whether a dilemma requires a skill is read from its text (`textRequiresSkill`): the
  // bot's model of it needs an attempt, and the play has none. A reveal moves no card, so the dilemmas not removed stay
  // on top as they were: "after you reveal a card, it returns to the location it was revealed from" (Glossary ›
  // reveal, p. 19).
  boughtByCost("The remaining dilemmas return to their owner's dilemma pile.", {
    steps: [
      revealCards({ kind: 'dilemmaPileTop', count: 4 }),
      { kind: 'removeFromGame', of: { kind: 'revealedThisWay', costAtLeast: 1, requiresNoSkill: true } },
    ],
    text: "Reveal the top four dilemmas of an opponent's dilemma pile and remove each dilemma that has a cost of 1 or more and does not require a skill from the game. The remaining dilemmas return to their owner's dilemma pile.",
    needsOpponentDilemmaPile: true,
  }),
]);
