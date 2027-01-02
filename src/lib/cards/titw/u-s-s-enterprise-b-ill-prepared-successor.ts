import { crewPersonnel, hasWholeIcon } from '../../modifiers/words';
import { scoreOnCompletion } from '../../triggers/events/missionCompleted';
import { defineCard } from '../model';

// (#2943) Three [TOS] personnel of the crews of the ships at the completed mission, stopped or not: "aboard" reads no
// stop. The stop of this ship is the use's cost, which a stopped ship cannot pay; the ship need not be at that mission,
// which the text does not ask.
export default defineCard('U.S.S. Enterprise-B Ill-Prepared Successor', [
  scoreOnCompletion(
    'When your complete a mission, if three of youe [TOS] personnel are aboard at that mission, you may stop this ship to score 10 points.',
    'table',
    {
      where: (event, { view }) =>
        view.missions
          .filter((m) => m.index === event.missionIndex)
          .flatMap((m) => m.ships.flatMap(crewPersonnel))
          .filter((c) => hasWholeIcon(c, '[tos]')).length >= 3,
    },
    10,
    { may: true, useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] },
  ),
]);
