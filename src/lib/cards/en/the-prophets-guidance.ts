import { toPlay } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { fromDiscardToHand } from '../../effectSteps';
import { ordered } from '../effectAbilities';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { type Condition, commands } from '../../tableView';

// The Prophets' Guidance's play requirement (#2604): two unstopped Vedeks, the keyword of the card data.
const PROPHETS_GUIDANCE_REQUIREMENT: Condition = commands(commandedPersonnel({ keyword: 'vedek' }), 'Vedeks', {
  min: 2,
  text: 'you must command two Vedeks',
});

export default defineCard("The Prophets' Guidance", [
  // The play requirement (#2604): two unstopped Vedeks, the keyword of the card data. The rule check warns on a play
  // without it, and the order shows it as its condition.
  modifier('To play this interrupt, you must command two Vedeks.', PLAYED, toPlay(PROPHETS_GUIDANCE_REQUIREMENT)),
  // An interrupt's order (#2604), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10). The
  // verb take, one [Baj] personnel of the discard pile into the hand.
  ordered({
    text: 'Take a [Baj] personnel from your discard pile into hand.',
    cost: [],
    condition: { kind: 'table', ...PROPHETS_GUIDANCE_REQUIREMENT },
    steps: [fromDiscardToHand(1, '[Baj] personnel', [{ types: ['personnel'], affiliations: ['bajoran'] }])],
  }),
]);
