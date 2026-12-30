import { defineCard } from '../model';
import { ordered } from '../effectAbilities';
import { modifier, PLAYED } from '../modifierAbilities';
import { toPlay } from '../../modifiers/builders';
import { type Condition, commandsNone } from '../../tableView';
import { cardTitleOf } from '../../cardTitle';

// Forcing Their Way's play requirement (#2605): no ship of the card title U.S.S. Voyager, any subtitle, on the player's
// ship rows. "When you name a card, you do so by card title only" (Glossary › naming cards, p. 18).
const NO_VOYAGER: Condition = commandsNone(
  { of: 'ships', where: (s) => (s.cardTitle ?? cardTitleOf(s.title).toLowerCase()) === 'u.s.s. voyager' },
  { text: 'you must not command {U.S.S. Voyager}' },
);

export default defineCard('Forcing Their Way', [
  // The play requirement (#2605): the rule check warns on a play without it, and the order shows it as its condition.
  modifier('To play this interrupt, you must not command {U.S.S. Voyager}.', PLAYED, toPlay(NO_VOYAGER)),
  // An interrupt's order, used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10). The cost
  // discards a Nucleogenic card of the hand, a keyword of the card data. The place takes a [Voy] personnel with the
  // skill Treachery from the hand aboard the player's ship of the card title U.S.S. Equinox; with no Equinox the place
  // has no effect and the cost is not refunded: "you may take that action even if it will have no effect" (Glossary ›
  // actions › Effects, p. 15). A place is no play (Glossary › play and place, p. 18), so no cost is paid for it.
  ordered({
    text: 'Discard a Nucleogenic card from hand to place a [Voy] Treachery personnel from hand aboard your {U.S.S. Equinox}.',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ keywords: ['nucleogenic'] }], text: 'a Nucleogenic card' } }],
    condition: { kind: 'table', ...NO_VOYAGER },
    steps: [
      {
        kind: 'place',
        of: {
          kind: 'fromHand',
          count: 1,
          test: [{ types: ['personnel'], icons: ['[voy]'], skills: ['treachery'] }],
          text: 'a [Voy] Treachery personnel',
        },
        to: { kind: 'aboardShip', titled: 'U.S.S. Equinox', text: 'your {U.S.S. Equinox}' },
      },
    ],
  }),
]);
