import { download, shuffle } from '../../effectSteps';
import { missionAbility, COMPLETED, standingCost, COST_RELATED } from '../missionAbilities';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { missionRuleModel, isCompleted } from '../../costModels/titles/missionRule';

const POPULATION_9_BILLION = 'Population 9 Billion - All Borg';

export default defineCard('Saturn Continue Invasion', [
  missionAbility('Saturn', 'When you complete this mission, you may download {Population 9 Billion - All Borg}.', COMPLETED, {
    trigger: 'onComplete',
    completion: { kind: 'download', steps: [download(1, POPULATION_9_BILLION, [{ titles: [POPULATION_9_BILLION] }]), shuffle()] },
  }),
  standingCost('Saturn', 'When you play Population 9 Billion - All Borg, if this mission is complete, it is cost 1.', COST_RELATED),
  costAction(
    'When you play Population 9 Billion - All Borg, if this mission is complete, it is cost 1.',
    missionRuleModel('Saturn Continue Invasion', 'Saturn', (play, facts, slot) =>
      isCompleted(facts, slot) && play.title === 'Population 9 Billion - All Borg' ? { cost: 1, reason: 'mission completed' } : null,
    ),
  ),
]);
