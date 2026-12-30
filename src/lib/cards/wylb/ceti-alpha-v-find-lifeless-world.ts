import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { defineCard } from '../model';
import { draw } from '../../effectSteps';

export default defineCard('Ceti Alpha V Find Lifeless World', [
  // The six discards are the use's cost (#2150): with fewer than six cards in hand there is no offer.
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of your turn, you may discard six cards from hand to draw five cards.',
      'mission',
      { kind: 'turnStarted' },
      [draw(5)],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 6, text: 'six cards' } }] },
    ),
  ),
]);
