import { score } from '../../effectSteps';
import { defineCard } from '../model';
import { coverUserPasses } from '../../triggers/events/missionCompleted';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

// (#2283) Involved in the completion, and one of the cover's users (`cover: 'any'`) is a Kai, a Vedek or a Prylar other
// than Solbor himself.
export default defineCard('Solbor Faithful Attendant', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When you complete a mission involving this personnel, if your Kai, other Prylar, or Vedek used a skill to complete it, score 5 points.',
      'table',
      {
        kind: 'missionCompleted',
        cover: 'any',
        where: (event, context) =>
          !!context.source &&
          event.involved.includes(context.source.id) &&
          coverUserPasses([{ keywords: ['kai', 'prylar', 'vedek'] }], { others: true })(event, context),
      },
      [score(5)],
    ),
  ),
]);
