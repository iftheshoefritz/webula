import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Giotto Security Chief', [
  costAction(
    'You may play this personnel at cost +2 to prevent and overcome the first dilemma he faces this turn that has a cost of 1 or more and does not require a skill.',
    mayCostModel(2, 'Prevent a dilemma'),
  ),
]);
