import { defineCard } from '../model';
import { ONCE_EACH_TURN } from '../../useLimit';
import { ordered } from '../effectAbilities';

export default defineCard('Edward Jellico Brusque Martinet', [
  // (#3053) "This mission" is the mission he is at, and a skill "required by" it is one its requirements name
  // (`skillRequiredHere`); he may be the personnel stopped. "Each player": the opponent's draw deck is not on the solo
  // table (#2242, #1758), so only the player reveals. The cards that are not interrupts stay on top in the same order
  // (Glossary › reveal, p. 19).
  ordered({
    text: 'Stop your personnel present with a skill required by this mission to make each player reveal the top three cards of their deck. Discard all interrupts revealed this way. You may do this only once each turn.',
    cost: [
      {
        kind: 'stop',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'] }],
          text: 'your personnel present with a skill required by this mission',
          present: true,
          skillRequiredHere: true,
        },
      },
    ],
    limit: ONCE_EACH_TURN,
    steps: [
      {
        kind: 'reveal',
        of: { kind: 'drawDeckTop', count: 3 },
        discardEach: { test: [{ types: ['interrupt'] }], testText: 'interrupt' },
      },
    ],
  }),
]);
