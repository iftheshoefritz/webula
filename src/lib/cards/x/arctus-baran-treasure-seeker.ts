import { defineCard } from '../model';
import { downloadEach } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

// (#2264) A user of the completion's cover (`cover: 'user'`). The Artifact goes into the core when it is an event,
// and present with him, into his away team or crew, otherwise: one download, each card to its route (`each`, #2320).
export default defineCard('Arctus Baran Treasure Seeker', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When this personnel uses a skill to complete a mission, you may download an Artifact card and place it in your core (if it is an event) or present with this personnel (if it is an equipment).',
      'table',
      { kind: 'missionCompleted', cover: 'user' },
      [
        downloadEach(
          1,
          'Artifact',
          [{ keywords: ['artifact'] }],
          [{ to: { kind: 'core' }, test: [{ types: ['event'] }] }, { to: { kind: 'presentWithThis' } }],
          'and place it in your core (if it is an event) or present with this personnel',
        ),
      ],
      { may: true },
    ),
  ),
]);
