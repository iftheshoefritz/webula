import { defineCard } from '../model';
import { shipWithCommanderAt } from '../../tableView';
import { scoreOnCompletion } from '../../triggers/events/missionCompleted';

export default defineCard('Mission Accomplished', [
  // "Plays in your core."
  scoreOnCompletion(
    'When you complete a mission, if you command a staffed ship at that mission with its Commander aboard, score 5 points.',
    'core',
    {},
    5,
    { condition: shipWithCommanderAt() },
  ),
]);
