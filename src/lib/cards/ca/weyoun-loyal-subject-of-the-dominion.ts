import { draw } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';

// (#2269) "Uses a skill to complete a mission": he is a user of the completion's cover (`cover: 'user'`), which the
// completion then asks the player for.
export default defineCard('Weyoun Loyal Subject of the Dominion', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When this personnel uses a skill to complete a mission, you may draw a card.',
      'table',
      { kind: 'missionCompleted', cover: 'user' },
      [draw(1)],
      {
        may: true,
      },
    ),
  ),
]);
