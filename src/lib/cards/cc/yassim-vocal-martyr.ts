import { defineCard } from '../model';
import { discardACard } from '../../playModels/rows';
import { whenPlayed, ordered } from '../effectAbilities';
import { killThis } from '../../effectSteps';

export default defineCard('Yassim Vocal Martyr', [
  whenPlayed('When you play this personnel, discard a card from hand.', discardACard()),
  // No cost (#3043): the kill is the order's effect. The saying is not modelled; the order's text in the log says it.
  // "Destroy and Kill mean that the card comes from in play." (Play and Draw Cards › Important Game Terms, p. 9): she
  // goes from play to the discard pile.
  ordered({ text: 'Say "Evil must be opposed" and kill this personnel.', cost: [], steps: [killThis()] }),
]);
