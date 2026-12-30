import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Matt Decker Vengeful Commodore', [
  costAction('You may play this personnel at cost +3 to destroy an event.', mayCostModel(3, 'Destroy an event')),
]);
