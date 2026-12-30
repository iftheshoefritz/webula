import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('U.S.S. Constitution', [
  mustCommand('ship', 4, '[TOS]'),
  costAction('You may play this ship at cost +3 to draw four cards.', mayCostModel(3, 'Draw four cards')),
]);
