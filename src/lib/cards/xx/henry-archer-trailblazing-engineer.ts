import { defineCard } from '../model';
import { ordered } from '../effectAbilities';
import { drawUpTo } from '../../effectSteps';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Henry Archer Trailblazing Engineer', [
  // "Order - Discard a [SF] ship from hand to draw up to two cards. You may do this only once each turn."
  ordered({
    text: 'Discard a [SF] ship from hand to draw up to two cards. You may do this only once each turn.',
    cost: [
      {
        kind: 'discard',
        of: { kind: 'fromHand', count: 1, test: [{ types: ['ship'], affiliations: ['starfleet'] }], text: 'a [SF] ship' },
      },
    ],
    limit: ONCE_EACH_TURN,
    steps: [drawUpTo(2, false)],
  }),
]);
