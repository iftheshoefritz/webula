import { joinEngagement } from '../../effectSteps';
import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { engagementBeganAboard } from '../../triggers/events/combat';
import { triggered } from '../actionAbilities';

// Kurn Squadron Commander (#2726): the same verb join, on the ship he is aboard, at the mission of the engagement.
export default defineCard('Kurn Squadron Commander', [
  triggered(
    { when: 'engagement.begins' },
    triggerRow(
      'When an engagement involving your [Kli] ship begins at this mission, if this personnel is aboard a ship, that ship may join that engagement.',
      'table',
      { kind: 'engagementBegan', where: engagementBeganAboard([{ types: ['ship'], affiliations: ['klingon'] }]) },
      [joinEngagement('aboard')],
      { may: true },
    ),
  ),
]);
