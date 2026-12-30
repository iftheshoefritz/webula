import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Juel Ducane Above Reproach', [
  // (#2910) A place, not a play: "When you "place" a card somewhere in play … you have not "played" that card" (Glossary
  // › play and place, p. 18), so no cost is paid. Aboard the player's first ship of the keyword Temporal; with none, the
  // discard pile offers no personnel and the place has no effect (Glossary › actions › Effects, p. 15). "You may": the
  // place has a Skip, which places none.
  whenPlayed(
    'When you play this personnel, you may take a [Fed] personnel from your discard pile and place him or her aboard your Temporal ship.',
    {
      steps: [
        {
          kind: 'place',
          of: {
            kind: 'pickedFromSource',
            source: { kind: 'discardPile' },
            upTo: 1,
            test: [{ types: ['personnel'], affiliations: ['federation'] }],
            testText: 'a [Fed] personnel',
          },
          to: { kind: 'aboardShip', keyword: 'temporal', text: 'your Temporal ship' },
          may: true,
        },
      ],
      text: 'You may take a [Fed] personnel from your discard pile and place him or her aboard your Temporal ship.',
    },
  ),
]);
