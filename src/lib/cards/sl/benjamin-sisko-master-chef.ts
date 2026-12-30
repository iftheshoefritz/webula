import { playFromDiscardAsIfInHand } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Benjamin Sisko Master Chef', [
  // (#2912) One Artifact of any type (`Artifact.` in `Keywords`), played by the table's own play and charged as from the
  // hand (`playAsIfInHand`).
  whenPlayed('When you play this personnel, you may play an Artifact from your discard pile as if it were in your hand.', {
    steps: [playFromDiscardAsIfInHand(1, 'Artifact', [{ keywords: ['artifact'] }])],
    text: 'You may play an Artifact from your discard pile as if it were in your hand.',
  }),
]);
