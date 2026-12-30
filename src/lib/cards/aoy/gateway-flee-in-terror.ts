import { missionAbility, COMPLETED } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Gateway Flee in Terror', [
  missionAbility('Gateway', 'When you complete this mission, flip it over.', COMPLETED, {
    trigger: 'onComplete',
    completion: { kind: 'flip' },
  }),
]);
