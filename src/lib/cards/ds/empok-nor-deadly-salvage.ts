import { defineCard } from '../model';
import { killRandom } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('Empok Nor Deadly Salvage', [
  // Step 3.g of a bot attempt here (#2185): "those personnel" are the unstopped attempting personnel the event names;
  // the page rolls the one killed (`killRandom`).
  triggered(
    { when: 'dilemma.aboutToFace' },
    triggerRow(
      'When your personnel are about to face a dilemma here, randomly select one of those personnel to be killed.',
      'mission',
      { kind: 'aboutToFaceDilemma', where: (event, { sourceSlot }) => sourceSlot?.index === event.missionIndex },
      [killRandom()],
    ),
  ),
]);
