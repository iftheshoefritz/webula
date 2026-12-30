import { mustCommandClause, toPlay, mustCommandPersonnel } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { score } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { personnel } from '../../tableView';
import { ONE_COPY_EACH_TURN } from '../../useLimit';

export default defineCard('For Cardassia!', [
  // The play requirement and its limit, as Homeward Bound's (#2402): the rule check warns on a play without them.
  {
    ...modifier(
      `${mustCommandClause('interrupt', 3, '[Car]')} You may play only one copy of this interrupt each turn.`,
      PLAYED,
      toPlay(mustCommandPersonnel(3, '[Car]')),
    ),
    limit: ONE_COPY_EACH_TURN,
  },
  // (#2644) "When you complete a mission …": a response to the completion (5.a, Glossary › attempting missions, p. 16),
  // an interrupt of the hand played by its use while the play requirement holds, removed from the game, not
  // destroyed. "Worth 30 or less points": the completed mission's points. "Personnel who cost 1 or less involved": the
  // personnel involved in the completion, by their printed cost. The row's one copy each turn counts the use of every
  // copy (`allCopies`).
  {
    ...triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When you complete a mission worth 30 or less points, if you have three or more personnel who cost 1 or less involved, score 10 points. Remove this interrupt from the game.',
        'hand',
        {
          kind: 'missionCompleted',
          where: (event, { view }) => {
            if ((view.missions[event.missionIndex]?.points ?? Infinity) > 30) return false;
            const involved = new Set(event.involved);
            return personnel(view, { unstopped: false }).filter((p) => involved.has(p.id) && p.cost <= 1).length >= 3;
          },
        },
        [score(10)],
        { may: true, removeFromGame: true, limit: ONE_COPY_EACH_TURN, condition: mustCommandPersonnel(3, '[Car]') },
      ),
    ),
    // The clause of the response states no limit: the play requirement's does.
    limit: undefined,
  },
]);
