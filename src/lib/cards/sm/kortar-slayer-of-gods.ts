import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { playFromDiscardAsIfInHand } from '../../effectSteps';

export default defineCard('Kortar Slayer of Gods', [
  // (#2912) "Klingon" is the species: "any time the actual word (Klingon, Romulan, etc.) is a reference to species"
  // (Glossary › species), whatever the affiliation. Each is played by the table's own play and charged as from the hand
  // (`playAsIfInHand`).
  whenPlayed(
    'When you play this personnel, you may play up to two Klingon personnel from your discard pile as if they were in your hand.',
    {
      steps: [playFromDiscardAsIfInHand(2, 'Klingon personnel', [{ types: ['personnel'], species: ['klingon'] }])],
      text: 'You may play up to two Klingon personnel from your discard pile as if they were in your hand.',
    },
  ),
]);
