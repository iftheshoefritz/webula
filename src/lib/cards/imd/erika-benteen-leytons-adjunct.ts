import { defineCard } from '../model';
import { unstop } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

// (#2282) "Uses a skill to complete a mission": she is a user of the completion's cover (`cover: 'user'`). The discard
// is the use's cost; the unstop takes every stopped [Fed] personnel at the completed mission.
export default defineCard("Erika Benteen Leyton's Adjunct", [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When this personnel uses a skill to complete a mission, you may discard a personnel who has a cost of 4 or more from hand to unstop all your stopped [Fed] personnel at this mission.',
      'table',
      { kind: 'missionCompleted', cover: 'user' },
      [
        unstop(0, 'stopped [Fed] personnel at this mission', [{ types: ['personnel'], affiliations: ['federation'] }], {
          at: 'eventMission',
          each: true,
        }),
      ],
      {
        may: true,
        useCost: [
          {
            kind: 'discard',
            of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'], costAtLeast: 4 }], text: 'a personnel of cost 4 or more' },
          },
        ],
      },
    ),
  ),
]);
