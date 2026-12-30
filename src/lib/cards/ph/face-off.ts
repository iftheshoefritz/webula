import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { ordered } from '../effectAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Face Off', [
  mustCommand('event', 3, '[Vid]'),
  // (#2557) "your captive" is a personnel in the player's brig (Other Important Rules › Brig and Captives, p. 13). The
  // +1 goes to each [Vid] personnel the player commands at the use, each change keyed to its card, so one played later
  // gets none. It lasts until `nextTurn`, the start of the player's next turn on this table. The opponent's "-1" is
  // not modelled: the table holds no opponent's personnel in play.
  ordered({
    text: "Kill your captive to make each of your [Vid] personnel attributes +1 and each opponent's personnel attributes -1 until the start of your next turn. You may do this only once each turn.",
    cost: [{ kind: 'kill', of: { kind: 'captive' } }],
    limit: ONCE_EACH_TURN,
    steps: [
      {
        kind: 'modify',
        of: { kind: 'commandedPersonnel', test: [{ types: ['personnel'], affiliations: ['vidiian'] }] },
        changes: { integrity: 1, cunning: 1, strength: 1 },
        text: 'make each of your [Vid] personnel attributes +1 until the start of your next turn',
      },
    ],
  }),
]);
