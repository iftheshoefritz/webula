import { defineCard } from '../model';
import { fromDiscardToHand } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';

// (#2264) A user of the completion's cover (`cover: 'user'`), which the completion then asks the player for.
export default defineCard("T'Pol Non-believer", [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When this personnel uses a skill to complete a mission, you may take an Artifact or event from your discard pile into hand. You may do this only once each turn.',
      'table',
      { kind: 'missionCompleted', cover: 'user' },
      [fromDiscardToHand(1, 'Artifact or event', [{ keywords: ['artifact'] }, { types: ['event'] }])],
      { may: true, limit: ONCE_EACH_TURN },
    ),
  ),
]);
