import { toPlay } from '../../modifiers/builders';
import { ownCardBeneath } from '../../tableView';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

export default defineCard('Opportunity Seized', [
  // "To play this interrupt, discard a card from beneath your {Ferenginar}." (#2624) is the cost of its order, which
  // the order pays: only a card of the player's own, never a dilemma of the bot's. As a play requirement the rule
  // check warns while none is there. With no such card the order is not offered.
  modifier(
    'To play this interrupt, discard a card from beneath your {Ferenginar}.',
    PLAYED,
    toPlay(ownCardBeneath('Ferenginar', { text: 'you have a card of yours beneath your Ferenginar' })),
  ),
  // Its "When an opponent plays an interrupt" response, and the "Place this interrupt beneath your {Ferenginar}" that
  // ends it, wait for an opponent's play (#2440), so the order plays the interrupt to the discard pile (Execute
  // Orders, p. 10). The player picks one of their [Fer] ships; Range +4 until `nextTurn` (Execute Orders › Move a
  // Ship, p. 10).
  ordered({
    text: 'Your [Fer] ship is Range +4 until the end of the turn.',
    cost: [{ kind: 'discard', of: { kind: 'beneathMission', title: 'Ferenginar', text: 'a card from beneath your Ferenginar' } }],
    steps: [
      {
        kind: 'modify',
        of: { kind: 'yourShip', test: [{ types: ['ship'], affiliations: ['ferengi'] }], text: 'your [Fer] ship' },
        changes: { range: 4 },
        text: 'your [Fer] ship is Range +4 until the end of the turn',
      },
    ],
  }),
]);
