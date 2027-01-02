import { defineCard } from '../model';
import { fromBotBrigPerUser } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { atThatMission } from '../../triggers/events/missionCompleted';

// (#2283) The bot's brig is the opponent's brig of a bot game (`dilemmaPileIsBot`); a game by hand has no opponent's
// brig. One personnel for each user of the cover (`cover: 'any'`), aboard the player's ship here: the verb place (#2318).
export default defineCard('Akritirian Detention Facility Prison Break', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      "When you complete this mission, for each personnel that used a skill to complete this mission, take one of your personnel from your opponent's brig and place him or her aboard your ship here.",
      'mission',
      {
        kind: 'missionCompleted',
        cover: 'any',
        where: (event, context) => context.view.dilemmaPileIsBot && atThatMission(event, context),
      },
      [fromBotBrigPerUser()],
    ),
  ),
]);
