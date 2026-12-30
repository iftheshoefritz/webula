import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('George Stocker Starbase Commodore', [
  costAction('You may play this personnel at cost +2 to download a [TOS] ship.', mayCostModel(2, 'Download a [TOS] ship')),
]);
