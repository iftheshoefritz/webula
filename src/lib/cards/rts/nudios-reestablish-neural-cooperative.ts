import { fromDiscardToDeckBottom } from '../../effectSteps';
import { onThisCompleted } from '../../triggers/events/missionCompleted';
import { defineCard } from '../model';

export default defineCard('Nudios Reestablish Neural Cooperative', [
  // (#2822) 0 to 3 personnel of the species Borg, "in any order": the order picked, the last one at the very bottom.
  onThisCompleted(
    'When you complete this mission, you may take up to three Borg from your discard pile and place them on the bottom of your deck in any order.',
    [fromDiscardToDeckBottom('up to three Borg', [{ types: ['personnel'], species: ['borg'] }], 3)],
    { may: true },
  ),
]);
