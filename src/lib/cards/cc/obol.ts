import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Obol', [
  // (#2909) A card of the hand, 0 or 1 of them, beneath the first of the player's missions of the card title Ferenginar.
  // With no Ferenginar the hand offers no card, and the place has no effect (Glossary › actions › Effects, p. 15).
  whenPlayed('When you play this personnel, you may place a card from hand beneath your Ferenginar.', {
    steps: [
      {
        kind: 'place',
        of: { kind: 'fromHand', count: 1, upTo: true, text: 'a card' },
        to: { kind: 'beneathMission', title: 'Ferenginar' },
      },
    ],
    text: 'You may place a card from hand beneath your Ferenginar.',
  }),
]);
