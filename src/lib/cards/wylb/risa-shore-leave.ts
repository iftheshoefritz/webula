import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { defineCard } from '../model';
import { scorePerUserSpecies } from '../../effectSteps';
import { atThatMission } from '../../triggers/events/missionCompleted';

// (#2262) The species of the cover the completion recorded (`cover: 'any'`), each personnel's whole species value, as
// Cheron counts. The cover is the default one until the completion asks for it (#2269).
export default defineCard('Risa Shore Leave', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When you complete this mission, score 5 points for each different species of personnel who uses his or her skills to complete this mission.',
      'mission',
      { kind: 'missionCompleted', cover: 'any', where: atThatMission },
      [scorePerUserSpecies(5)],
    ),
  ),
]);
