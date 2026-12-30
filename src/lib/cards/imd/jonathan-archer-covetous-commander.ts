import { defineCard } from '../model';
import { score } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';

// (#2282) A user of the cover, with an empty hand when the completion's offer is taken.
export default defineCard('Jonathan Archer Covetous Commander', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When this personnel uses a skill to complete a mission, if you have no cards in hand, score 5 points. You may do this only once each turn.',
      'table',
      { kind: 'missionCompleted', cover: 'user', where: (_, { view }) => view.hand.length === 0 },
      [score(5)],
      { limit: ONCE_EACH_TURN },
    ),
  ),
]);
