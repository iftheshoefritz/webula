import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Opaka Healer', [
  // (#2826) "May": each of them counts the higher of its two attributes, and the player taps nothing.
  selfGain(
    'While this personnel is attempting a [GQ] mission, each Kai, Prylar, and Vedek at that mission may meet Cunning and Strength requirements of that mission using Integrity.',
    {
      span: 'attemptingMission',
      mission: { quadrant: 'g' },
      meets: {
        required: ['cunning', 'strength'],
        by: 'integrity',
        who: [{ traits: ['kai'] }, { traits: ['prylar'] }, { traits: ['vedek'] }],
        each: true,
        missionOnly: true,
      },
    },
  ),
]);
