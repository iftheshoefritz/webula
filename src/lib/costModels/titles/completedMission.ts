import { completedMissionRequiring } from '../../tableView';
import { minusWhen } from '../factsSource';
import { CostModel } from '../model';
import { ownWhen, withRows } from '../rows';

// The helpers of the cost models of the personnel that cost −4 when the player has completed a mission requiring one of two skills
// (#1694). A requirement "requires" a skill when the skill appears in it as a word, either side of an
// "or".
// Each card's model is its cost ability, in its definition in `src/lib/cards/` (#2001).

/** Whether `mission`'s requirement text names `skill` as a word: the shared `requiresSkill`. */
export { requiresSkill as missionRequires } from '../../tableView';

/** "If you have completed a mission requiring <one of `skills`>, cost −4." */
const ifCompletedRequiring = (...skills: string[]) => minusWhen(completedMissionRequiring(skills), 4);

// Each reads "When you play this personnel, if you have completed a mission requiring <X> or <Y>,
// he (she) is cost -4."
export const completedMissionModel = (title: string, label: string, ...skills: string[]): CostModel =>
  withRows({ title, label, family: 'ownCost' }, ownWhen(completedMissionRequiring(skills), 4));

/** The choice of a personnel's play (#1761): "You may play this personnel at cost +2 to name a dilemma." */
export const NAME_DILEMMA_LABEL = '+2: name a dilemma';

// A play that names a dilemma (#1761): the −4 above when it applies, and always the choice to play him at cost +2 to
// name a dilemma, from the cost the play has. A choice, so his own cost stays a hook, not a row.
export function tristanAdams(title: string, label: string, ...skills: string[]): CostModel {
  const minus = ifCompletedRequiring(...skills);
  return {
    title,
    label,
    family: 'ownCost',
    playCost: (play, facts) => {
      const own = minus(play, facts);
      const cost = own?.cost ?? play.printed;
      return {
        cost,
        reason: own?.reason ?? 'you may name a dilemma',
        choice: { label: NAME_DILEMMA_LABEL, cost: cost + 2, nameDilemma: true },
      };
    },
  };
}
