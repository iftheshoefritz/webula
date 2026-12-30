import { fromDiscardToDeckTop } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

// "At the end of each of your turns" (#2190), a "may": one card of the discard pile on top of the draw deck, no
// shuffle. The clause quotes the card data, typo and all. The play requirement is not modelled.
export default defineCard('Duranja', [
  triggered(
    { turn: 'end' },
    triggerRow(
      'At the end of each of your turns, you make take a card from your discard pile and place it on top of your deck.',
      'core',
      { kind: 'turnEnding' },
      [fromDiscardToDeckTop()],
      { may: true },
    ),
  ),
]);
