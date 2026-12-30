import { toPlay } from '../../modifiers/builders';
import { type Condition, commands } from '../../tableView';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

// Cryptic Revelation's play requirement (#2619): three unstopped [Baj] personnel.
const CRYPTIC_REVELATION_REQUIREMENT: Condition = commands(commandedPersonnel({ affiliation: 'bajoran' }), '[Baj] personnel', {
  min: 3,
  text: 'you must command three [Baj] personnel',
});

export default defineCard('Cryptic Revelation', [
  // "To play this interrupt, you must command three [Baj] personnel. Order - Examine the top three cards of your deck.
  // Take one card into hand, place one card on the bottom of your deck, and remove one card from the game." (#2619)
  modifier('To play this interrupt, you must command three [Baj] personnel.', PLAYED, toPlay(CRYPTIC_REVELATION_REQUIREMENT)),
  // The player takes one, then assigns the other two in one pick, one to the bottom and one out of the game, in the
  // card's order (`restEach`): with two cards the second goes to the bottom, with one it is taken. "you must perform as
  // much as you can and ignore the rest" (Glossary › actions › Effects, p. 15).
  ordered({
    text: 'Examine the top three cards of your deck. Take one card into hand, place one card on the bottom of your deck, and remove one card from the game.',
    cost: [],
    condition: { kind: 'table', ...CRYPTIC_REVELATION_REQUIREMENT },
    steps: [
      {
        kind: 'examine',
        count: 3,
        take: { kind: 'fixed', count: 1 },
        mustTake: true,
        rest: 'bottomOrdered',
        restEach: ['bottom', 'removed'],
      },
    ],
  }),
]);
