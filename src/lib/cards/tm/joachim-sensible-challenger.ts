import { revealCards, removeRevealedDilemmasFromGame, shuffleDilemmaPile } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

// Joachim (#2026): in a bot game only, on the bot's dilemma pile. The card data's text has no dash after "Order",
// as Korby's. Composed of the verbs (#2308): reveal the top of the dilemma pile, remove those revealed this way that
// have a copy beneath a planet mission, and shuffle the pile; one stage, one record and one undo. A copy beneath any of
// the player's planet missions counts, completed or not; a removed card goes to the discard pile flagged
// `removedFromGame` (Glossary › remove from the game, p. 19).
export default defineCard('Joachim Sensible Challenger', [
  ordered(
    {
      text: "Lose 5 points to reveal cards from the top of an opponent's dilemma pile equal to the number of your completed planet missions. Remove each revealed dilemma that has a copy beneath your planet mission from the game. That opponent shuffles their dilemma pile.",
      cost: [{ kind: 'score', points: -5 }],
      steps: [
        revealCards({ kind: 'dilemmaPileTop', count: { kind: 'completedMissions', missionType: 'planet' } }),
        removeRevealedDilemmasFromGame('planet'),
        shuffleDilemmaPile(),
      ],
      needsOpponentDilemmaPile: true,
    },
    "Order  Lose 5 points to reveal cards from the top of an opponent's dilemma pile equal to the number of your completed planet missions. Remove each revealed dilemma that has a copy beneath your planet mission from the game. That opponent shuffles their dilemma pile.",
  ),
]);
