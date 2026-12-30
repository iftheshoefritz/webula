import { draw } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Damar Ambitious Glinn', [
  // "Order - Discard a [Car] ship from hand to draw three cards. You may do this only once each turn."
  ordered({
    text: 'Discard a [Car] ship from hand to draw three cards. You may do this only once each turn.',
    cost: [
      {
        kind: 'discard',
        of: { kind: 'fromHand', count: 1, test: [{ types: ['ship'], affiliations: ['cardassian'] }], text: 'a [Car] ship' },
      },
    ],
    limit: ONCE_EACH_TURN,
    steps: [draw(3)],
  }),
]);
