import { standingCost, COST_RELATED } from '../missionAbilities';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { missionRuleModel, minusFor } from '../../costModels/titles/missionRule';
import { printedHeadquartersRule, noOtherHeadquartersRule } from '../placeAbilities';

export default defineCard('Romulus Patient Stronghold', [
  printedHeadquartersRule('You may play [Rom] cards and equipment at this mission.'),
  noOtherHeadquartersRule('You cannot command another headquarters mission.'),
  standingCost('Romulus', "When you play a {D'deridex-class ship}, it is cost -1.", COST_RELATED),
  costAction(
    "When you play a {D'deridex-class ship}, it is cost -1.",
    missionRuleModel('Romulus Patient Stronghold', 'Romulus', (play) =>
      play.type === 'ship' && play.shipClass === "d'deridex class" ? minusFor(play, 1, "D'deridex-class ship") : null,
    ),
  ),
]);
