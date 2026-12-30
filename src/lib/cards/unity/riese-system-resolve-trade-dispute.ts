import { keywordEvent } from '../missionAbilities';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { keywordEventRule } from '../../costModels/titles/missionRule';

export default defineCard('Riese System Resolve Trade Dispute', [
  keywordEvent('Riese System', 'When you play a Commodity event, if this mission is complete, that event is cost -1.'),
  costAction(
    'When you play a Commodity event, if this mission is complete, that event is cost -1.',
    keywordEventRule('Riese System Resolve Trade Dispute', 'Riese System', 'commodity'),
  ),
]);
