import { type Condition, commands } from '../../tableView';
import { toPlay } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';
import { commandedPersonnel } from '../../costModels/titles/commanded';

// You Could Be Invaluable's play requirement (#2619): two unstopped [Fed][Maq] personnel.
const YOU_COULD_BE_INVALUABLE_REQUIREMENT: Condition = commands(
  commandedPersonnel({ affiliation: 'federation', icon: '[maq]' }),
  '[Fed][Maq] personnel',
  { min: 2, text: 'you must command two [Fed][Maq] personnel' },
);

export default defineCard('You Could Be Invaluable', [
  // "To play this interrupt, you must command two [Fed][Maq] personnel. Order - Reveal the top four cards of your deck
  // and take a non-[Maq] personnel revealed into hand. Place the remaining cards on the bottom of your deck in any
  // order." (#2619)
  modifier('To play this interrupt, you must command two [Fed][Maq] personnel.', PLAYED, toPlay(YOU_COULD_BE_INVALUABLE_REQUIREMENT)),
  // A reveal, not an examine (Glossary › reveal, p. 19): the log names the four cards. The take is a must while one
  // passes; the rest go to the bottom in the player's order.
  ordered({
    text: 'Reveal the top four cards of your deck and take a non-[Maq] personnel revealed into hand. Place the remaining cards on the bottom of your deck in any order.',
    cost: [],
    condition: { kind: 'table', ...YOU_COULD_BE_INVALUABLE_REQUIREMENT },
    steps: [
      {
        kind: 'examine',
        count: 4,
        take: { kind: 'fixed', count: 1 },
        mustTake: true,
        test: [{ types: ['personnel'], notIcons: ['[maq]'] }],
        testText: 'a non-[Maq] personnel',
        rest: 'bottomOrdered',
        reveal: true,
      },
    ],
  }),
]);
