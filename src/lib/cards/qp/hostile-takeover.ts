import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { stopEachUser } from '../../effectSteps';
import { atThatMission } from '../../triggers/events/missionCompleted';

// (#2263) A bot dilemma placed on the mission (its pile model, `titles/completionCover.ts`): the completion half is
// this row, from the mission card's placed cards, at the completed mission only. Mandatory, so no "may". It reads the
// cover (`cover: 'any'`), so the completion asks for one whenever it lies on that mission.
export default defineCard('Hostile Takeover', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When you complete this mission, stop each personnel that used a skill to complete that mission.',
      'missionCard',
      { kind: 'missionCompleted', cover: 'any', where: atThatMission },
      [stopEachUser()],
    ),
  ),
]);
