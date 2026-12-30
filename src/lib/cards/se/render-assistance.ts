import { joinEngagement } from '../../effectSteps';
import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

// Render Assistance (#2726): an interrupt of the hand at the begin of an engagement (Other Important Rules ›
// Engagements, p. 14), the verb join. Every ship involved is the player's. The player picks the ship among the staffed
// ships at that mission not involved yet: "Only staffed ships may join an engagement." With none it is not offered.
export default defineCard('Render Assistance', [
  triggered(
    { when: 'engagement.begins' },
    triggerRow(
      'When an engagement involving your ship begins, another one of your ships at that mission joins the engagement.',
      'hand',
      { kind: 'engagementBegan' },
      [joinEngagement('another')],
      { may: true },
    ),
  ),
]);
