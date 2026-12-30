import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('William Smillie Commander in Chief', [
  // (#3020) As Martok Founder's: a Strength requirement is met by the Integrity of the [TOS] personnel of the attempt, he
  // too, when that total is higher than everyone's Strength. The total counts no other personnel's Integrity.
  selfGain(
    'While this personnel is attempting a [Kli] mission, you may meet Strength requirements using the Integrity of your [TOS] personnel involved instead.',
    {
      span: 'attemptingMission',
      mission: { missionIcons: ['[kli]'] },
      meets: { required: 'strength', by: 'integrity', who: { icons: ['[tos]'] } },
    },
  ),
]);
