import { changeDraw, changeSpend } from '../../effectSteps';
import { missionAbility, ATTEMPT_BEGINS } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Class 9 Nebula Bypass Disputed Region', [
  missionAbility(
    'Class 9 Nebula',
    'When you begin a mission attempt here, if all of your personnel involved are of the same affiliation, subtract one from the number of dilemmas your opponent may draw and one from the total cost they may spend on dilemmas.',
    ATTEMPT_BEGINS,
    {
      trigger: 'onAttemptStart',
      condition: { kind: 'attempting', query: { oneAffiliation: true } },
      change: { steps: [changeDraw(-1), changeSpend(-1)] },
    },
  ),
]);
