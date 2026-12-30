import { fromDiscardToDeckTop } from '../../effectSteps';
import { toPlay, mustCommandPersonnel } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

export default defineCard('Souls of the Dead', [
  // The play requirement (#2604): the rule check warns on a play without it, and the order shows it as its condition.
  modifier('To play this interrupt, you must command three [Baj] personnel.', PLAYED, toPlay(mustCommandPersonnel(3, '[Baj]'))),
  // An interrupt's order (#2604), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This
  // includes playing interrupts"). The verb place, one card of the discard pile to the top of the draw deck, no shuffle.
  ordered({
    text: 'Place a card from your discard pile on top of your deck.',
    cost: [],
    condition: { kind: 'table', ...mustCommandPersonnel(3, '[Baj]') },
    steps: [fromDiscardToDeckTop()],
  }),
]);
