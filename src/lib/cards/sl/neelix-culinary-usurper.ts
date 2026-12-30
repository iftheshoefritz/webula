import { draw } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

// (#2264) A user of the completion's cover (`cover: 'user'`), which the completion then asks the player for.
export default defineCard('Neelix Culinary Usurper', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When this personnel uses a skill to complete a space mission, you may discard a card from hand to draw two cards.',
      'table',
      { kind: 'missionCompleted', cover: 'user', mission: { type: 's' } },
      [draw(2)],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
    ),
  ),
]);
