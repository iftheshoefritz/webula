import { missionAbility, COMPLETED } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Bassen Rift Interdict Genocidal Praetor', [
  missionAbility(
    'Bassen Rift',
    "When you complete this mission, each ship here is destroyed unless you place a personnel involved who costs 4 or more in their owner's discard pile.",
    COMPLETED,
    { trigger: 'onComplete', completion: { kind: 'discardOrDestroy', min: 4 } },
  ),
]);
