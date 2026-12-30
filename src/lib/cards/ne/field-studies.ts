import { losePoints, revealCards, revealedBeneathMission } from '../../effectSteps';
import { defineCard } from '../model';
import { resolvedAs } from '../effectAbilities';

export default defineCard('Field Studies', [
  // (#2548) In a bot game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is the bot's, "an
  // opponent's dilemma pile"; in a game by hand the event resolves by hand. The condition of play, "a completed mission
  // and three [Fed] personnel at your space mission", is not checked. "Lose 5 points to reveal" is the score's stage,
  // then the reveal's: the revealed space and dual dilemmas go beneath the space mission the player picks, "that
  // mission", the first by default. "Replace the remaining cards in any order": the rest stay on top of the bot's pile
  // in the order revealed, since the examine rest `topOrdered` reorders only the draw deck.
  resolvedAs(
    "To play this event, you must command acompleted mission and three [Fed] personnel at your space mission. Lose 5 points to reveal the top two cards of an opponent's dilemma pile. Place face up beneath that mission any dilemmas that could be faced there. Replace the remaining cards in any order. Destroy this event.",
    [losePoints(5), revealCards({ kind: 'dilemmaPileTop', count: 2 }), revealedBeneathMission('your space mission', 'space')],
    { needsOpponentDilemmaPile: true },
  ),
]);
