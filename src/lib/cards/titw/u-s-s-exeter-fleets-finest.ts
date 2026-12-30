import { mayCostModel } from '../../costModels/titles/mayCost';
import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { costAction } from '../costAbilities';

export default defineCard("U.S.S. Exeter Fleet's Finest", [
  mustCommand('ship', 4, '[TOS]'),
  costAction(
    'You may play this ship at cost +2 to take up to two equipment cards from your discard pile into hand.',
    mayCostModel(2, 'Take two equipment'),
  ),
]);
