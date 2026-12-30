import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Christopher Pike Bold Commander', [
  costAction('You may play this personnel at cost +1 to draw two cards.', mayCostModel(1, 'Draw two cards')),
]);
