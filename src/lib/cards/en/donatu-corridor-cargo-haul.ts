import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { draw } from '../../effectSteps';
import { allOf, movesToHere, destinationIncomplete } from '../../triggers/events/shipMoved';

// (#2153) Not modelled: "Your ship here cannot move to a [HQ] mission."
export default defineCard('Donatu Corridor Cargo Haul', [
  triggered(
    { when: 'ship.moved' },
    triggerRow(
      'When your ship moves to this mission, if it is incomplete, you may stop one of your Acquisition personnel aboard to draw a card.',
      'mission',
      { kind: 'shipMoved', where: allOf(movesToHere, destinationIncomplete) },
      [draw(1)],
      {
        may: true,
        useCost: [
          {
            kind: 'stop',
            of: {
              kind: 'yourPersonnel',
              test: [{ types: ['personnel'], skills: ['acquisition'] }],
              text: 'one of your Acquisition personnel aboard',
              present: true,
            },
          },
        ],
      },
    ),
  ),
]);
