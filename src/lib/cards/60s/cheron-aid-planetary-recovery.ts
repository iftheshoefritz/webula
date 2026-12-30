import { score } from '../../effectSteps';
import { missionAbility, COMPLETED } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Cheron Aid Planetary Recovery', [
  missionAbility('Cheron', 'When you complete this mission, if four or more different species were involved, score 5 points.', COMPLETED, {
    trigger: 'onComplete',
    completion: { kind: 'score', condition: { kind: 'species', min: 4 }, steps: [score(5)] },
  }),
]);
