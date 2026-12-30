import { standingCost, WHILE_COST } from '../missionAbilities';
import { defineCard } from '../model';
import { costFactsSource } from '../../costModels/factsSource';
import { costRule } from '../costAbilities';
import { count } from '../../tableView';
import { missionRuleModel, isVidiianPersonnel, firstVidiianPersonnel, minusFor } from '../../costModels/titles/missionRule';
import { printedHeadquartersRule, noOtherHeadquartersRule } from '../placeAbilities';

export default defineCard('Vidiia Locus of Infection', [
  printedHeadquartersRule('You may play [Vid] cards, [NA] cards, and equipment at this mission.'),
  noOtherHeadquartersRule('You cannot command another headquarters mission or {Terrasphere 8}.'),
  standingCost(
    'Vidiia',
    'While you command fewer than seven personnel, the first [Vid] personnel you play each turn is cost -2.',
    WHILE_COST,
  ),
  // "While you command fewer than seven personnel, the first [Vid] personnel you play each turn is cost -2."
  // (#1750) The count is the unstopped personnel of every away team and crew before the play, never the
  // brig (`CostFacts.commanded`).
  costRule(
    'While you command fewer than seven personnel, the first [Vid] personnel you play each turn is cost -2.',
    missionRuleModel('Vidiia Locus of Infection', 'Vidiia', (play, facts) => {
      const source = costFactsSource(facts);
      const n = count(source, { of: 'personnel', unstopped: true });
      return isVidiianPersonnel(play) && n < 7 && firstVidiianPersonnel.holds(source)
        ? minusFor(play, 2, `${firstVidiianPersonnel.text(source)}, ${n} personnel commanded`)
        : null;
    }),
    WHILE_COST,
  ),
]);
