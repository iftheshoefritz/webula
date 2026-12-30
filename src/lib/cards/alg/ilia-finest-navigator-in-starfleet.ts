import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Ilia Finest Navigator in Starfleet', [
  costAction('You may play this personnel at cost -2 to ignore her next ability.', mayCostModel(-2, 'Ignore her next ability')),
]);
