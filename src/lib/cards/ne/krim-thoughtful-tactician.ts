import { takeNamedDilemmas } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

// Krim (#2026): in a bot game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is the bot's; "Lose 5
// points" then "stop this personnel", one payment; the name, the take beneath a completed mission and the shuffle in
// one stage.
export default defineCard('Krim Thoughtful Tactician', [
  ordered({
    text: 'Lose 5 points and stop this personnel to name a dilemma. Choose an opponent to take each copy of that dilemma from his or her dilemma pile, place them beneath your completed mission, then shuffle and replace his or her dilemma pile face down.',
    cost: [
      { kind: 'score', points: -5 },
      { kind: 'stop', of: { kind: 'thisCard' } },
    ],
    steps: [takeNamedDilemmas()],
    needsOpponentDilemmaPile: true,
  }),
]);
