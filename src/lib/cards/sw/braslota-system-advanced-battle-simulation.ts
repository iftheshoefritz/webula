import { keywordEvent } from '../missionAbilities';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { keywordEventRule } from '../../costModels/titles/missionRule';

export default defineCard('Braslota System Advanced Battle Simulation', [
  keywordEvent('Braslota System', 'When you play a Maneuver event, if this mission is complete, that event is cost -1'),
  costAction(
    'When you play a Maneuver event, if this mission is complete, that event is cost -1',
    keywordEventRule('Braslota System Advanced Battle Simulation', 'Braslota System', 'maneuver'),
  ),
]);
