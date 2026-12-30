import { score } from '../../effectSteps';
import { missionAbility, COMPLETED } from '../missionAbilities';
import { defineCard } from '../model';
import { printedHeadquartersRule } from '../placeAbilities';

export default defineCard("Earth Humanity's Home", [
  printedHeadquartersRule('You may play [SF] cards, [NA] cards, and equipment at this mission.'),
  // Only the player's missions count: "no other space mission" of an opponent is not on the table.
  missionAbility('Earth', 'When you complete a space mission, if no other space mission has been completed, score 10 points.', COMPLETED, {
    trigger: 'onComplete',
    completion: {
      kind: 'score',
      condition: { kind: 'noOtherCompleted', missionType: 's' },
      steps: [score(10)],
      notChecked: "an opponent's completed space missions",
    },
    watches: { missionType: 's' },
  }),
]);
