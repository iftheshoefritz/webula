import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('William Gardner', [
  // (#2909) No "may": a card of the hand on top of the draw deck, none with an empty hand. The cards of the player's
  // hand are the player's own, so "its owner's deck" is the player's.
  whenPlayed("When you play this personnel, place a card from hand on top of its owner's deck.", {
    steps: [{ kind: 'place', of: { kind: 'fromHand', count: 1, text: 'a card' }, to: { kind: 'drawDeckTop' } }],
    text: "Place a card from hand on top of its owner's deck.",
  }),
]);
