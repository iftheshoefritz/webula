import { toPlay } from '../../modifiers/builders';
import { type Condition, allConditions, commands } from '../../tableView';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';
import { unstop } from '../../effectSteps';
import { commandedPersonnel } from '../../costModels/titles/commanded';

// Ruling Council's play requirement (#2605): its [HQ] {Mouth of the Wormhole}, any version, and three unstopped [TN]
// personnel with no Dissident keyword. [TN] is an icon of the card data.
const RULING_COUNCIL_REQUIREMENT: Condition = allConditions(
  commands({ of: 'missions', headquarters: true, titled: 'Mouth of the Wormhole' }, '[HQ] {Mouth of the Wormhole}'),
  commands(commandedPersonnel({ icon: '[tn]', where: (p) => !p.keywords.includes('dissident') }), 'non-Dissident [TN] personnel', {
    min: 3,
  }),
);

export default defineCard('Ruling Council', [
  // The play requirement (#2605): the rule check warns on a play without it, and the order shows it as its condition.
  modifier(
    'To play this interrupt, you must command [HQ] {Mouth of the Wormhole} and three non-Dissident [TN] personnel.',
    PLAYED,
    toPlay(RULING_COUNCIL_REQUIREMENT),
  ),
  // An interrupt's order, used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This includes
  // playing interrupts"). "Each of your stopped [TN] personnel": every one the player commands, anywhere, with no
  // pick, as Savar Alien Pawn's `each`.
  ordered({
    text: 'Unstop each of your stopped [TN] personnel.',
    cost: [],
    condition: { kind: 'table', ...RULING_COUNCIL_REQUIREMENT },
    steps: [unstop(0, 'stopped [TN] personnel', [{ types: ['personnel'], icons: ['[tn]'] }], { each: true })],
  }),
]);
