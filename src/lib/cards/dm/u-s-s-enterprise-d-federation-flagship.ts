import { hasWholeIcon } from '../../modifiers/words';
import { scoreOnCompletion, thisShipAtThatMission } from '../../triggers/events/missionCompleted';
import { defineCard } from '../model';

// (#2942) The ship at the completed space mission with three [Cmd] personnel of its crew, stopped or not: "aboard" reads
// no stop. On the solo table a completion leaves the attempting crew unstopped.
export default defineCard('U.S.S. Enterprise-D Federation Flagship', [
  scoreOnCompletion(
    'When you complete a space mission, if this ship is at that mission and you have three [Cmd] aboard this ship, score 10 points.',
    'table',
    {
      mission: { type: 's' },
      where: thisShipAtThatMission((ship) => ship.crew.filter((c) => c.type === 'personnel' && hasWholeIcon(c, '[cmd]')).length >= 3),
    },
    10,
  ),
]);
