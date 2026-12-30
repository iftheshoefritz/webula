import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('U.S.S. Enterprise Beautiful Lady', [
  mustCommand('ship', 4, '[TOS]'),
  costAction('You may play this ship at cost +4 to score 5 points.', mayCostModel(4, 'Score 5 points')),
]);
