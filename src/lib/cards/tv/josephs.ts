import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Josephs', [
  costAction(
    'You may play this personnel at cost +5 to make each player discard five cards from the top of his or her deck for each headquarters mission he or she commands.',
    mayCostModel(5, 'Discard from decks'),
  ),
]);
