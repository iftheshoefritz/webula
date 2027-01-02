import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { score } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { atThatMission, coverUsersOf } from '../../triggers/events/missionCompleted';

// (#2283) "Copies of two or more different personnel": two users of the cover (`cover: 'any'`) of different titles,
// each with a card of its title in the discard pile.
export default defineCard('Parada II Expose Security Threat', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When your personnel complete this mission, if you have copies of two or more different personnel that each used a skill to complete this mission in your discard pile, score 10 points.',
      'mission',
      {
        kind: 'missionCompleted',
        cover: 'any',
        where: (event, context) => {
          if (!atThatMission(event, context)) return false;
          const discarded = new Set(context.view.discard.filter((c) => c.type === 'personnel').map((c) => c.title));
          return (
            new Set(
              coverUsersOf(event, context.view)
                .map(({ card }) => card.title)
                .filter((t) => discarded.has(t)),
            ).size >= 2
          );
        },
      },
      [score(10)],
    ),
  ),
]);
