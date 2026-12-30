import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { discardFromHand } from '../../effectSteps';

export default defineCard('Niala Intelligence Asset', [
  whenPlayed('When you play this ship, discard two cards from hand.', {
    steps: [discardFromHand(2)],
    text: 'Discard two cards from hand.',
  }),
]);
