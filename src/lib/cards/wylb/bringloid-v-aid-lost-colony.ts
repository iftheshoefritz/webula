import { rowAt } from '../../modifiers/builders';
import { missions as viewMissions, requiresSkill } from '../../tableView';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Bringloid V Aid Lost Colony', [
  // (#2926) Read where the table view builds its missions (`pointsChangeOf`): 10 fewer for each other mission in the
  // player's slots whose requirements name none of the three skills, so the point box and every "worth 40 or more"
  // reader read the current points. A headquarters mission requires nothing, so it counts. Scoring stays manual.
  modifier(
    'This mission is worth 10 fewer points for each other mission you command that does not require Biology, Diplomacy, or Leadership.',
    ALWAYS,
    rowAt('mission', 'self', {
      points: ({ view, slot }) =>
        -10 *
        viewMissions(view).filter((m) => m.index !== slot.index && !['Biology', 'Diplomacy', 'Leadership'].some((s) => requiresSkill(m, s)))
          .length,
    }),
  ),
]);
