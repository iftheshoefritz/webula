import { standingCost, WHILE_COST } from '../missionAbilities';
import { defineCard } from '../model';
import { costRule } from '../costAbilities';
import { costFactsSource } from '../../costModels/factsSource';
import {
  missionRuleModel,
  isCompleted,
  isPersonnelPlay,
  landingQuadrant,
  firstDeltaPersonnel,
  minusFor,
} from '../../costModels/titles/missionRule';

export default defineCard('Kelsid II Establish Settlement', [
  standingCost(
    'Kelsid II',
    'While this mission is complete, the first personnel you play at a [DQ] mission each turn is cost -1.',
    WHILE_COST,
  ),
  costRule(
    'While this mission is complete, the first personnel you play at a [DQ] mission each turn is cost -1.',
    missionRuleModel('Kelsid II Establish Settlement', 'Kelsid II', (play, facts, slot) =>
      isCompleted(facts, slot) &&
      isPersonnelPlay(play) &&
      landingQuadrant(play, facts) === 'd' &&
      firstDeltaPersonnel.holds(costFactsSource(facts))
        ? minusFor(play, 1, firstDeltaPersonnel.text(costFactsSource(facts)))
        : null,
    ),
    WHILE_COST,
  ),
]);
