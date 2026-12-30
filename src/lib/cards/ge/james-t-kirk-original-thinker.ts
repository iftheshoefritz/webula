import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { preventAndOvercomeUnrevealed } from '../../effectSteps';

export default defineCard('James T. Kirk Original Thinker', [
  // Step 3.b of a bot attempt (#2186): "if this personnel is attempting a mission" is the event's own subjects, the
  // unstopped attempting personnel. The dilemma is overcome face down, never revealed, so no reveal snapshot is taken.
  triggered(
    { when: 'dilemma.aboutToReveal' },
    triggerRow(
      'When a dilemma is about to be revealed, if this personnel is attempting a mission, you may remove him from the game to prevent and overcome that dilemma.',
      'self',
      { kind: 'aboutToRevealDilemma', self: true },
      [preventAndOvercomeUnrevealed()],
      { may: true, useCost: [{ kind: 'remove', of: { kind: 'thisCard' } }] },
    ),
    'prevent',
  ),
]);
