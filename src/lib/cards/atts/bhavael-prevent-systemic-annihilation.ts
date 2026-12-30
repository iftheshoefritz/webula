import { keywordEvent } from '../missionAbilities';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { keywordEventRule } from '../../costModels/titles/missionRule';

export default defineCard("B'hava'el Prevent Systemic Annihilation", [
  keywordEvent("B'hava'el", 'When you play a Paranoia event, if this mission is complete, that event is cost -1.'),
  costAction(
    'When you play a Paranoia event, if this mission is complete, that event is cost -1.',
    keywordEventRule("B'hava'el Prevent Systemic Annihilation", "B'hava'el", 'paranoia'),
  ),
]);
