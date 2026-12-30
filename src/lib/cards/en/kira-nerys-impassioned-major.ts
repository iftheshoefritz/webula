import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { fromDiscardOrBotBrigToHand } from '../../effectSteps';

// (#2264) A user of the completion's cover (`cover: 'user'`). "An opponent's brig" is the bot's, in a bot game; a
// game by hand has none, so only the discard pile.
export default defineCard('Kira Nerys Impassioned Major', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      "When this personnel uses a skill to complete a mission, you may take one of your personnel from an opponent's brig or from your discard pile into hand.",
      'table',
      { kind: 'missionCompleted', cover: 'user' },
      [fromDiscardOrBotBrigToHand(1, 'personnel', [{ types: ['personnel'] }])],
      { may: true },
    ),
  ),
]);
