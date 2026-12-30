import { download, shuffle } from '../../effectSteps';
import { toPlay } from '../../modifiers/builders';
import { type Condition, commands } from '../../tableView';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

// Symbol of Devotion's play requirement (#2619): an unstopped Kai, Prylar or Vedek, each a keyword of the card data.
const SYMBOL_OF_DEVOTION_REQUIREMENT: Condition = commands(
  [commandedPersonnel({ keyword: 'kai' }), commandedPersonnel({ keyword: 'prylar' }), commandedPersonnel({ keyword: 'vedek' })],
  'a Kai, Prylar, or Vedek',
  { text: 'you must command a Kai, Prylar, or Vedek' },
);

export default defineCard('Symbol of Devotion', [
  // "To play this interrupt, you must command a Kai, Prylar, or Vedek. Order - Download a [Baj] personnel, then place
  // the Kai, Prylar, or Vedek you command on the bottom of your deck." (#2619)
  modifier('To play this interrupt, you must command a Kai, Prylar, or Vedek.', PLAYED, toPlay(SYMBOL_OF_DEVOTION_REQUIREMENT)),
  // The download into the hand and its shuffle, then the place of one Kai, Prylar or Vedek the player commands, their
  // pick, from play to the very bottom of the deck. A stopped one counts: "When your card is stopped, you do not "lose
  // command" of that card" (Glossary › stopped, p. 19). With none, the place has no effect.
  ordered({
    text: 'Download a [Baj] personnel, then place the Kai, Prylar, or Vedek you command on the bottom of your deck.',
    cost: [],
    condition: { kind: 'table', ...SYMBOL_OF_DEVOTION_REQUIREMENT },
    steps: [
      download(1, 'a [Baj] personnel', [{ types: ['personnel'], affiliations: ['bajoran'] }]),
      shuffle(),
      {
        kind: 'place',
        of: {
          kind: 'pickedFromSource',
          source: { kind: 'commandedPersonnel' },
          upTo: 1,
          exactly: true,
          test: [{ types: ['personnel'], keywords: ['kai', 'prylar', 'vedek'] }],
          testText: 'the Kai, Prylar, or Vedek',
        },
        to: { kind: 'drawDeckBottom' },
      },
    ],
  }),
]);
