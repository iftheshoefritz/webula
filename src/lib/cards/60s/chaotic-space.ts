import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

// (#3283) A bot dilemma placed on the attempting ship (its pile model, `titles/set60S.ts`). Its Damage is this row: a
// move, or a placement, of that ship at a different mission warns under "Check uniqueness and limits"
// (`ruleWarningsOf`), and lands, as every permission of the table does. The spend of four counters that removes it is
// not modelled (#3284).
export default defineCard('Chaotic Space', [
  modifier(
    'Damage - This ship cannot move to (or be placed at) a different mission.',
    ALWAYS,
    rowAt('placedOnShip', 'itsShip', { move: 'forbid' }, { words: 'this ship cannot move to (or be placed at) a different mission' }),
  ),
]);
