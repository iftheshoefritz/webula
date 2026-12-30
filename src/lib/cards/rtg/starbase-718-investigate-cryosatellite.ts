import { missionAbility, COMPLETED } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Starbase 718 Investigate Cryosatellite', [
  missionAbility(
    'Starbase 718',
    'When your personnel complete this mission, you may place any number of unique personnel with a total cost of 6 or less from your discard pile at your headquarters mission where they could be played.',
    COMPLETED,
    { trigger: 'onComplete', completion: { kind: 'discardToHq', cap: 6 } },
  ),
]);
