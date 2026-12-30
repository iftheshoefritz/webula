import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { downloadToDiscard } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';

// (#2284) A user of the completion's cover (`cover: 'user'`) at a [GQ] mission. "Each player": the player's own
// download only, to the discard pile.
export default defineCard('Paxton Reese Stellar Cartographer', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      "When this personnel uses a skill to complete a [GQ] mission, each player may download a personnel and place him or her in his or her owner's discard pile.",
      'table',
      { kind: 'missionCompleted', cover: 'user', mission: { quadrant: 'g' } },
      [downloadToDiscard('personnel', [{ types: ['personnel'] }])],
      { may: true },
    ),
  ),
]);
