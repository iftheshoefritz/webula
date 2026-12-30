import { defineCard } from '../model';
import { discardACard } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Kira Nerys Reformed Collaborator', [
  whenPlayed('When you play this personnel, discard a card from hand.', discardACard()),
]);
