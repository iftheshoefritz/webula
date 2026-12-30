import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';
import { discardACard } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Rom Undercover Spy', [
  whenPlayed('When you play this personnel, discard a card from hand.', discardACard()),
  // The card data misspells Engineer "Enginner": the clause quotes it as printed, and the row reads Engineer.
  selfGain('While this personnel is present with your Dissident, he gains Astrometrics, Enginner, and Programming.', {
    span: 'attemptingMission',
    skills: ['Astrometrics', 'Engineer', 'Programming'],
    partner: { anyOf: [{ traits: ['dissident'] }], count: 1 },
  }),
]);
