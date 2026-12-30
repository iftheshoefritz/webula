import { keywordEvent } from '../missionAbilities';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { keywordEventRule } from '../../costModels/titles/missionRule';

export default defineCard('Devidia II Access Temporal Conduit', [
  keywordEvent('Devidia II', 'When you play a Temporal event, if you have completed this mission, that event is cost -1.'),
  costAction(
    'When you play a Temporal event, if you have completed this mission, that event is cost -1.',
    keywordEventRule('Devidia II Access Temporal Conduit', 'Devidia II', 'temporal'),
  ),
]);
