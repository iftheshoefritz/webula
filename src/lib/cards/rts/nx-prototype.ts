import { shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { movesToNonHeadquarters } from '../../triggers/events/shipMoved';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

// (#2153) Not modelled: "This ship is Range -1 for each Human aboard." and "When a Damage card is placed on this ship,
// you may download a [SF] card."
export default defineCard('NX-Prototype', [
  triggered(
    { when: 'ship.moved' },
    triggerRow(
      'When this ship moves to a non-headquarters mission, you may download a Damage card and place it on this ship.',
      'self',
      { kind: 'shipMoved', self: true, where: movesToNonHeadquarters },
      [
        {
          kind: 'download',
          of: { kind: 'test', test: [{ damage: true }], testText: 'a Damage card' },
          upTo: 1,
          to: { kind: 'onThis' },
          may: true,
        },
        shuffle(),
      ],
      { may: true },
    ),
  ),
]);
