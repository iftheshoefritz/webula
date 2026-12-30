import { standingCost, WHILE_COST } from '../missionAbilities';
import { defineCard } from '../model';
import { costRule } from '../costAbilities';
import { costFactsSource } from '../../costModels/factsSource';
import { missionRuleModel, isCompleted, isAndroid, firstAndroid } from '../../costModels/titles/missionRule';

export default defineCard('Exo III Seek Lost Scientist', [
  standingCost('Exo III', 'While this mission is complete, the first Android played each turn is cost 1.', WHILE_COST),
  costRule(
    'While this mission is complete, the first Android played each turn is cost 1.',
    missionRuleModel('Exo III Seek Lost Scientist', 'Exo III', (play, facts, slot) =>
      isCompleted(facts, slot) && isAndroid(play) && firstAndroid.holds(costFactsSource(facts))
        ? { cost: 1, reason: firstAndroid.text(costFactsSource(facts)) }
        : null,
    ),
    WHILE_COST,
  ),
]);
