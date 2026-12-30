import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('U.S.S. Constellation Dead Hulk', [
  mustCommand('ship', 4, '[TOS]'),
  costAction(
    'You may play this ship at cost +2 to take a card from your discard pile and place it on top of your deck.',
    mayCostModel(2, 'Take a card from discard'),
  ),
]);
