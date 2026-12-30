import { equallyFromDiscardToDeckTop } from '../../effectSteps';
import { toPlay } from '../../modifiers/builders';
import { type Condition, commands } from '../../tableView';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

// Lasting Peace's play requirement (#2620): an unstopped [Baj] personnel with the skill Diplomacy.
const LASTING_PEACE_REQUIREMENT: Condition = commands(
  commandedPersonnel({ affiliation: 'bajoran', skill: 'diplomacy' }),
  'a [Baj] Diplomacy personnel',
  {
    text: 'you must command a [Baj] Diplomacy personnel',
  },
);

export default defineCard('Lasting Peace', [
  // The play requirement (#2620): the rule check warns on a play without it, and the order shows it as its condition.
  modifier('To play this interrupt, you must command a [Baj] Diplomacy personnel.', PLAYED, toPlay(LASTING_PEACE_REQUIREMENT)),
  // An interrupt's order (#2620), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This
  // includes playing interrupts"). The verb place, any number of personnel of the discard pile, as many [Baj] as not, on
  // top of the draw deck in the order picked, no shuffle. "An equal number" may be none of each.
  ordered({
    text: 'Place an equal number of [Baj] personnel and non-[Baj] personnel from your discard pile on top of your deck in any order.',
    cost: [],
    condition: { kind: 'table', ...LASTING_PEACE_REQUIREMENT },
    steps: [
      equallyFromDiscardToDeckTop(
        'an equal number of [Baj] personnel and non-[Baj] personnel',
        [{ types: ['personnel'] }],
        [{ affiliations: ['bajoran'] }],
      ),
    ],
  }),
]);
