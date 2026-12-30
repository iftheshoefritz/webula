import { keywordEvent } from '../missionAbilities';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { keywordEventRule } from '../../costModels/titles/missionRule';

export default defineCard('Levinius V Advanced Combat Training', [
  keywordEvent('Levinius V', 'When you play an Assault event, if this mission is complete, that event is cost -1.'),
  costAction(
    'When you play an Assault event, if this mission is complete, that event is cost -1.',
    keywordEventRule('Levinius V Advanced Combat Training', 'Levinius V', 'assault'),
  ),
]);
