import { defineCard } from '../model';
import { boughtByCost } from '../effectAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Spock Science Officer', [
  costAction(
    "You may play this personnel at cost +2 to examine the top four dilemmas of an opponent's dilemma pile and remove one from the game.",
    mayCostModel(2, 'Remove a dilemma'),
  ),
  // (#3090) In a bot game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is the bot's, "an
  // opponent's dilemma pile". The examine moves no card, and the removal takes the one the player picks of the four
  // (`pileTop`), so the others stay on top in the same order. An examine is private: the log counts the examined
  // dilemmas and names only the removed one (#1561).
  boughtByCost('Replace the remaining cards in the same order.', {
    steps: [
      { kind: 'examine', of: { kind: 'dilemmaPileTop', count: 4 } },
      { kind: 'removeFromGame', of: { kind: 'pickedDilemma', pileTop: 4 } },
    ],
    text: "Examine the top four dilemmas of an opponent's dilemma pile and remove one from the game. Replace the remaining cards in the same order.",
    needsOpponentDilemmaPile: true,
  }),
]);
