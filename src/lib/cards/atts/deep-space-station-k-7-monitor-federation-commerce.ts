import { standingCost, COST_RELATED } from '../missionAbilities';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { missionRuleModel, isCompleted, isPersonnelPlay, hasKeyword, minusFor } from '../../costModels/titles/missionRule';

export default defineCard('Deep Space Station K-7 Monitor Federation Commerce', [
  // The placement on an opponent's mission or ship is not checked: the table has none.
  standingCost(
    'Deep Space Station K-7',
    "When you play an Infiltrator, if this mission is complete, that personnel is cost -1 and you may place him or her on an opponent's planet mission or aboard an opponent's ship.",
    COST_RELATED,
  ),
  // "When you play an Infiltrator, if this mission is complete, that personnel is cost -1 and you may place
  // him or her on an opponent's planet mission or aboard an opponent's ship." The table has no opponent's
  // mission, so only the cost counts.
  costAction(
    "When you play an Infiltrator, if this mission is complete, that personnel is cost -1 and you may place him or her on an opponent's planet mission or aboard an opponent's ship.",
    missionRuleModel('Deep Space Station K-7 Monitor Federation Commerce', 'Deep Space Station K-7', (play, facts, slot) =>
      isCompleted(facts, slot) && isPersonnelPlay(play) && hasKeyword(play, 'infiltrator')
        ? minusFor(play, 1, 'Infiltrator, mission completed')
        : null,
    ),
  ),
]);
