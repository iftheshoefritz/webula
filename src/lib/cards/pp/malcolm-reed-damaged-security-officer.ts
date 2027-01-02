import { triggerRow } from '../../triggers/model';
import { engagementBeganInvolvingThis } from '../../triggers/events/combat';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';
import { preventEngagement } from '../../effectSteps';

export default defineCard('Malcolm Reed Damaged Security Officer', [
  // (#3069) A "may" row of the personnel on the table at the begin of an engagement that involves him, at a mission of
  // the region Delphic Expanse. The random discard is the use's cost, so with an empty hand it is not offered. The verb
  // prevents the engagement: no one wins, and its end stops each involved ship and personnel, him too.
  triggered(
    { when: 'engagement.begins' },
    triggerRow(
      'When an engagement involving this personnel at a Region: Delphic Expanse mission begins, you may discard a random card from hand to prevent that engagement and stop each personnel and ship involved.',
      'table',
      {
        kind: 'engagementBegan',
        where: (event, context) =>
          engagementBeganInvolvingThis(event, context) && !!context.view.missions[event.missionIndex]?.regions.includes('delphic expanse'),
      },
      [preventEngagement()],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'randomFromHand' } }] },
    ),
  ),
]);
