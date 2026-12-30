import { flipThisMission } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import {
  allConditions,
  thisMissionShowsFront,
  attemptedThisMissionThisTurn,
  thisMissionShowsBack,
  thisMissionNotFlippedThisTurn,
} from '../../tableView';
import { defineCard } from '../model';

const MERIDIAN_FRONT = 'At the end of your turn, if your personnel attempted this mission this turn, flip this mission.';

const MERIDIAN_BACK = 'At the end of your turn, if this mission has not flipped this turn, flip this mission.';

// A mission of two faces (#2189), one row each, offered while its face shows. Both clauses are mandatory. The front's
// flip shows the back, whose "has not flipped this turn" then fails, so the mission turns over once a turn at most.
// Trialus Stabilize Cascade Reaction's "your {Meridian} cannot flip from the front side" is not modelled.
export default defineCard('Meridian Explore Extradimensional World', [
  triggered(
    { turn: 'end' },
    triggerRow(MERIDIAN_FRONT, 'mission', { kind: 'turnEnding' }, [flipThisMission()], {
      condition: allConditions(thisMissionShowsFront(), attemptedThisMissionThisTurn()),
    }),
  ),
  triggered(
    { turn: 'end' },
    triggerRow(MERIDIAN_BACK, 'mission', { kind: 'turnEnding' }, [flipThisMission()], {
      condition: allConditions(thisMissionShowsBack(), thisMissionNotFlippedThisTurn()),
    }),
  ),
]);
