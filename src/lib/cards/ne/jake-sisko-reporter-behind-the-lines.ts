import { defineCard } from '../model';
import { discardACard } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Jake Sisko Reporter Behind the Lines', [
  whenPlayed('When you play this personnel, discard a card from hand.', discardACard()),
]);
