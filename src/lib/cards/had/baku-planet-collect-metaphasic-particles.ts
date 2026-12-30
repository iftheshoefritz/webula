import { kill, scorePerPick } from '../../effectSteps';
import { missionAbility, COMPLETED } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard("Ba'ku Planet Collect Metaphasic Particles", [
  // A personnel at this mission: an away team here or a crew of a ship here, stopped or not.
  missionAbility(
    "Ba'ku Planet",
    'When you complete this mission, you may kill up to three of your [NA] Honor personnel at this mission. Score 5 points for each.',
    COMPLETED,
    {
      trigger: 'onComplete',
      completion: {
        kind: 'kill',
        steps: [
          kill(3, '[NA] Honor personnel', [{ types: ['personnel'], affiliations: ['non-aligned'], skills: ['honor'] }]),
          scorePerPick(5),
        ],
      },
    },
  ),
]);
