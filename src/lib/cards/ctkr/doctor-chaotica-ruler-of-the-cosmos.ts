import { defineCard } from '../model';
import { preventAboutTo } from '../../triggers/titles/aboutTo';

export default defineCard('Doctor Chaotica Ruler of the Cosmos', [
  // "This personnel" (#2865, batch 4c-2 of #2763): his own pending kill, which on the solo table only a dilemma raises
  // (`preventAboutTo`). The use stops him in its place (`instead: 'stop'`), as Kelby's: "Only the word "prevent" will
  // prevent a dilemma effect from occurring in the first place" (Glossary › instead, p. 17). The cost is a card placed
  // on one of the player's Holoprogram events of the core (`onYourEvents`), placed in the discard pile, so with no such
  // card it is not offered.
  preventAboutTo(
    "When this personnel is about to be killed, you may place a card from one of your Holoprogram events in its owner's discard pile to stop him instead.",
    'self',
    ['kill'],
    () => true,
    [
      {
        kind: 'place',
        of: {
          kind: 'onYourEvents',
          test: [{ types: ['event'], keywords: ['holoprogram'] }],
          text: 'a card from one of your Holoprogram events',
        },
        to: { kind: 'discardPile' },
      },
    ],
    { self: true, instead: 'stop' },
  ),
]);
