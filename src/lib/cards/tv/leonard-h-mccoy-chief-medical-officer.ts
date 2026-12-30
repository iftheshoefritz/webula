import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Leonard H. McCoy Chief Medical Officer', [
  costAction(
    "You may play this personnel at cost +3 to take two dilemmas you own from beneath an opponent's mission and return them to your dilemma pile.",
    mayCostModel(3, 'Take back two dilemmas'),
  ),
]);
