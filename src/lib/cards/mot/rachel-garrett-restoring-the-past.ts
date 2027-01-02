import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { engagementBeganInvolvingThis } from '../../triggers/events/combat';
import { preventEngagement } from '../../effectSteps';
import { hasIcon } from '../../modifiers/words';
import { defineCard } from '../model';

export default defineCard('Rachel Garrett Restoring the Past', [
  // (#3069) A "may" row of the personnel aboard at the begin of an engagement that involves her and her [Pa][TNG] ship;
  // both are icons. Her kill is the use's cost, paid before the prevent, so she is not among the stopped, and the
  // engagement ends as prevented though her ship may have lost its staffing by it.
  triggered(
    { when: 'engagement.begins' },
    triggerRow(
      'When an engagement involving this personnel aboard your [Pa][TNG] ship begins, you may kill this personnel to prevent that engagement and stop each personnel and ship involved.',
      'table',
      {
        kind: 'engagementBegan',
        where: (event, context) =>
          engagementBeganInvolvingThis(event, context) &&
          (context.view.missions[event.missionIndex]?.ships ?? []).some(
            (s) =>
              event.ships.some((c) => c.id === s.id) &&
              s.crew.some((c) => c.id === context.source?.id) &&
              hasIcon(s, 'pa') &&
              hasIcon(s, 'tng'),
          ),
      },
      [preventEngagement()],
      { may: true, useCost: [{ kind: 'kill', of: { kind: 'thisCard' } }] },
    ),
  ),
]);
