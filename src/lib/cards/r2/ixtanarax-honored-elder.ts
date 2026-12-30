import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

// (#2262) Mandatory: the kill is the use's cost, offered when he is a user of the completion's cover (`cover: 'user'`).
export default defineCard("Ixtana'Rax Honored Elder", [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When this personnel uses one of his skills to complete a mission, he is killed.',
      'table',
      { kind: 'missionCompleted', cover: 'user' },
      [],
      {
        useCost: [{ kind: 'kill', of: { kind: 'thisCard' } }],
      },
    ),
  ),
]);
