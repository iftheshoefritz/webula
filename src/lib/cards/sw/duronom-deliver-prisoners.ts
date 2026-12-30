import { keywordEvent } from '../missionAbilities';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { keywordEventRule } from '../../costModels/titles/missionRule';

export default defineCard('Duronom Deliver Prisoners', [
  keywordEvent('Duronom', 'When you play a Capture or Punishment event, if this mission is complete, that event is cost -1.'),
  costAction(
    'When you play a Capture or Punishment event, if this mission is complete, that event is cost -1.',
    keywordEventRule('Duronom Deliver Prisoners', 'Duronom', 'capture', 'punishment'),
  ),
]);
