import { examineCards } from '../../effectSteps';
import { personnel } from '../../tableView';
import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('Math is Just Another Language', [
  // Step 3.g of a bot attempt (#2187): "your [SF] personnel" is one of the unstopped attempting personnel the event
  // names. An interrupt, so an optional offer from the hand, played to the discard pile by its use; the 5 points are
  // its use cost. The examine shows the stack and moves nothing.
  triggered(
    { when: 'dilemma.aboutToFace' },
    triggerRow(
      'When your [SF] personnel who has Anthropology and Programming is about to face a dilemma, lose 5 points to examine the dilemma stack.',
      'hand',
      {
        kind: 'aboutToFaceDilemma',
        where: (event, { view }) => {
          const programmers = new Set(personnel(view, { unstopped: true, skill: 'programming' }).map((c) => c.id));
          const fit = personnel(view, { unstopped: true, affiliation: 'starfleet', skill: 'anthropology' }).filter((c) =>
            programmers.has(c.id),
          );
          return event.personnel.some((p) => fit.some((c) => c.id === p.id));
        },
      },
      [examineCards({ kind: 'dilemmaStack' })],
      { may: true, useCost: [{ kind: 'score', points: -5 }] },
    ),
  ),
]);
