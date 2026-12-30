import { toPlay } from '../../modifiers/builders';
import { shipWithAboard, personnel } from '../../tableView';
import { fromDiscardToHand } from '../../effectSteps';
import type { Cost } from '../../costSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

// Left with No Choice (#2618): "kill your non-[Voy] personnel aboard your {U.S.S. Equinox}", the cost of each of its
// abilities, the player's pick of one.
const NON_VOY_ABOARD_EQUINOX = 'your non-[Voy] personnel aboard your {U.S.S. Equinox}';

const EQUINOX_KILL: Cost = [
  {
    kind: 'kill',
    of: {
      kind: 'yourPersonnelAboard',
      shipTitled: 'U.S.S. Equinox',
      test: [{ types: ['personnel'], notIcons: ['[voy]'] }],
      text: NON_VOY_ABOARD_EQUINOX,
    },
  },
];

// Left with No Choice (#2618): "a [Voy] Treachery personnel"; Treachery is a skill of the card data.
const VOY_TREACHERY = [{ types: ['personnel'], icons: ['[voy]'], skills: ['treachery'] }];

export default defineCard('Left with No Choice', [
  // "To play this interrupt, kill your non-[Voy] personnel aboard your {U.S.S. Equinox}." (#2618) is the cost of each
  // of its two abilities, before "to" (Glossary › actions, p. 15), which both pay. As a play requirement the rule check
  // warns while no such personnel is aboard a ship of that title the player commands, stopped or not.
  modifier(
    'To play this interrupt, kill your non-[Voy] personnel aboard your {U.S.S. Equinox}.',
    PLAYED,
    toPlay(
      shipWithAboard({ shipTitled: 'U.S.S. Equinox', where: (p) => !p.icons.includes('[voy]') }, NON_VOY_ABOARD_EQUINOX, {
        text: `you command ${NON_VOY_ABOARD_EQUINOX}`,
      }),
    ),
  ),
  // An interrupt of the hand (#2618) at the moments of the facing of a dilemma, a "While" one as Are You Brain Dead?!
  // (#2600): offered while an unstopped [Voy] Treachery personnel faces the dilemma, read on the table. Its use pays
  // the kill and takes one Nucleogenic card of the discard pile into the hand, the player's pick.
  triggered(
    { while: 'personnelFacing', during: 'facingDilemma' },
    triggerRow(
      'While your [Voy] Treachery personnel is facing a dilemma, take a Nucleogenic card from your discard pile into hand.',
      'hand',
      {
        kind: 'facingDilemma',
        where: (event, { view }) =>
          personnel(view, {
            unstopped: true,
            icon: '[voy]',
            skill: 'treachery',
            where: (p) => event.personnel.some((c) => c.id === p.id),
          }).length > 0,
      },
      [fromDiscardToHand(1, 'Nucleogenic card', [{ keywords: ['nucleogenic'] }])],
      { may: true, useCost: EQUINOX_KILL },
    ),
  ),
  // The order (#2618), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This includes
  // playing interrupts"), pays the kill, and places one [Voy] Treachery personnel of the discard pile on top of the
  // draw deck, the player's pick.
  ordered({
    text: "Take a [Voy] Treachery personnel from your discard pile and place him or her on top of his or her owner's deck.",
    cost: EQUINOX_KILL,
    steps: [
      {
        kind: 'place',
        of: {
          kind: 'pickedFromSource',
          source: { kind: 'discardPile' },
          upTo: 1,
          test: VOY_TREACHERY,
          testText: 'a [Voy] Treachery personnel',
        },
        to: { kind: 'drawDeckTop' },
      },
    ],
  }),
]);
