import { defineCard } from '../model';
import { CostMission } from '../../costModels/model';
import { costAction } from '../costAbilities';
import { ownModel, hasIcon, plural } from '../../costModels/titles/missionCount';

export default defineCard('Danica Erickson Well Read', [
  // The table chooses the [SF] mission with the most dilemmas beneath it, the first on a tie: always the player's
  // best choice (#2904).
  costAction(
    'When you play this personnel, choose a [SF] mission you command. This personnel is cost -1 for each dilemma beneath that mission.',
    ownModel('Danica Erickson Well Read', 'Danica Erickson', ({ play, facts }) => {
      const best = (facts.missions ?? [])
        .filter(hasIcon('[sf]'))
        .reduce<CostMission | null>((top, m) => (!top || m.dilemmasUnder > top.dilemmasUnder ? m : top), null);
      return best && best.dilemmasUnder > 0
        ? { cost: play.printed - best.dilemmasUnder, reason: `${plural(best.dilemmasUnder, 'dilemma', 'dilemmas')} beneath ${best.name}` }
        : null;
    }),
  ),
]);
