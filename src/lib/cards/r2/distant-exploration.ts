import { defineCard } from '../model';
import { scoreOnCompletion } from '../../triggers/events/missionCompleted';

export default defineCard('Distant Exploration', [
  // "Plays on your headquarters mission."
  {
    ...scoreOnCompletion(
      'When you complete a mission that has a different quadrant icon than this mission, score 5 points.',
      'missionCard',
      { where: (event, { sourceSlot }) => !!sourceSlot && event.quadrant !== sourceSlot.quadrant },
      5,
    ),
    rank: 10,
  },
]);
