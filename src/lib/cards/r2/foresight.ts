import { defineCard } from '../model';
import { examineReplace } from '../../effectSteps';
import { ordered } from '../effectAbilities';

export default defineCard('Foresight', [
  // "Order - Stop your [Bor] personnel to examine the top card of your deck, then place it on the top or bottom of
  // your deck." (#2017) The text names no place, so any unstopped [Bor] personnel of the player pays it.
  ordered({
    text: 'Stop your [Bor] personnel to examine the top card of your deck, then place it on the top or bottom of your deck.',
    cost: [
      {
        kind: 'stop',
        of: { kind: 'yourPersonnel', test: [{ types: ['personnel'], affiliations: ['borg'] }], text: 'one of your [Bor] personnel' },
      },
    ],
    steps: [examineReplace(1, 'topOrBottom')],
  }),
]);
