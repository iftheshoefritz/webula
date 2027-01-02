import { drawPerUser } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { coverUserPasses } from '../../triggers/events/missionCompleted';

// (#2283) Only "you may draw a card", one for each Vorta of the cover's users (`cover: 'any'`): the opponent's discard
// has no subject in a game by hand, and the bot keeps no hand.
export default defineCard('Building a Bridge', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When you complete a mission, for each Vorta that used any of his or her skills to complete that mission, each opponent discards a card from hand and you may draw a card.',
      'core',
      { kind: 'missionCompleted', cover: 'any', where: coverUserPasses([{ species: ['vorta'] }]) },
      [drawPerUser([{ species: ['vorta'] }])],
      { may: true },
    ),
  ),
]);
