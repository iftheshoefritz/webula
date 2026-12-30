import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { losePoints } from '../../effectSteps';
import { scoreAtLeast } from '../../tableView';
import { defineCard } from '../model';

// Both clauses are mandatory (#2190). The end's "lose 5 points" is `score` with -5, offered only with a score of 5 or
// more. The play requirement is not modelled.
export default defineCard('A Sight for Sore Eyes', [
  triggered(
    { turn: 'start' },
    triggerRow('At the start of each of your turns, score 5 points.', 'core', { kind: 'turnStarted' }, [{ kind: 'score', points: 5 }]),
  ),
  triggered(
    { turn: 'end' },
    triggerRow(
      'At the end of each of your turns, if you have at least 5 points, lose 5 points.',
      'core',
      { kind: 'turnEnding' },
      [losePoints(5)],
      {
        condition: scoreAtLeast(5),
      },
    ),
  ),
]);
