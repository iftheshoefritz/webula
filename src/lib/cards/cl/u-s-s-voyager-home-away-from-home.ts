import { defineCard } from '../model';
import { reportsToRule, NO_HEADQUARTERS } from '../placeAbilities';
import { whenPlayed } from '../effectAbilities';

export default defineCard('U.S.S. Voyager Home Away From Home', [
  // The deck builder's `reportsto:` value for a deck with no headquarters (#2107), with the cards the ship takes.
  reportsToRule(
    "While you do not command a headquarters mission, you may play this ship at {Caretaker's Array}. While this ship is at a [DQ] mission, you may play [Voy] personnel, [NA] personnel, and equipment aboard this ship.",
    { name: "Caretaker's Array Voyager", label: "Caretaker's Array (Voyager)" },
    NO_HEADQUARTERS,
  ),
  // (#2909) A place of the hand aboard the played ship, 0 to 2 [Voy] personnel. A place is no play (Glossary › play and
  // place, p. 18), so no cost is paid.
  whenPlayed('When you play this ship, you may place up to two [Voy] personnel from your hand aboard this ship.', {
    steps: [
      {
        kind: 'place',
        of: {
          kind: 'fromHand',
          count: 2,
          upTo: true,
          test: [{ types: ['personnel'], icons: ['[voy]'] }],
          text: 'up to two [Voy] personnel',
        },
        to: { kind: 'aboardThis' },
      },
    ],
    text: 'You may place up to two [Voy] personnel from your hand aboard this ship.',
  }),
]);
