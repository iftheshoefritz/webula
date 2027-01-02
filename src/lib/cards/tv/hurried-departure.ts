import { rowAt } from '../../modifiers/builders';
import { printedOf } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ABOUT_TO_MOVE } from '../modifierAbilities';
import { scoreOnCompletion, isNebula } from '../../triggers/events/missionCompleted';

export default defineCard('Hurried Departure', [
  modifier(
    'Plays in your core. When your ship is about to move from a mission that has a span of 4 or more, subtract 3 from the span total required.',
    ABOUT_TO_MOVE,
    rowAt('core', 'move', { span: { reduce: ({ from }) => (printedOf(from, 'span') >= 4 ? 3 : 0) } }),
  ),
  {
    ...scoreOnCompletion(
      'When you complete a Nebula mission, you may destroy this event to score 10 points.',
      'core',
      { where: (event, { view }) => isNebula(view.missions[event.missionIndex]) },
      10,
      { may: true, useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }] },
    ),
    rank: 10,
  },
]);
