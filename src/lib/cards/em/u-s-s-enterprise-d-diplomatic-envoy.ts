import { defineCard } from '../model';
import { hasCommanderAboard } from '../../tableView';
import { scoreOnCompletion, thisShipAtThatMission } from '../../triggers/events/missionCompleted';

// (#2942) "This mission" is the mission this ship is at (`thisShipAtThatMission`). Staffed is the rule of Execute
// Orders › Order – Move a Ship, p. 10 (`isStaffed`, the view's `staffed`). The second clause's "each player scores 5
// points" scores the player's 5 only: the opponent's half is not reachable on the solo table (#2242, #1758).
export default defineCard('U.S.S. Enterprise-D Diplomatic Envoy', [
  scoreOnCompletion(
    'When you complete this mission, if this ship is staffed, score 5 points.',
    'table',
    { where: thisShipAtThatMission((ship) => !!ship.staffed) },
    5,
  ),
  scoreOnCompletion(
    "When you complete this mission, if this ship's Commander is aboard, each player scores 5 points.",
    'table',
    { where: thisShipAtThatMission(hasCommanderAboard) },
    5,
  ),
]);
