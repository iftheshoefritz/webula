import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

// (#3283) A bot dilemma placed on the attempting ship (its pile model, `titles/set60S.ts`). Its Damage is this row: a
// move, or a placement, of that ship at a different mission warns under "Check uniqueness and limits"
// (`ruleWarningsOf`), and lands, as every permission of the table does. The spend of four counters (#3284) is a spend
// of a card placed on a ship (`cardSpends.ts`): offered on each copy in the Play and Draw segment, it removes that copy
// from the game, and with it the row.
export default defineCard('Chaotic Space', [
  modifier(
    'Damage - This ship cannot move to (or be placed at) a different mission.',
    ALWAYS,
    rowAt('placedOnShip', 'itsShip', { move: 'forbid' }, { words: 'this ship cannot move to (or be placed at) a different mission' }),
  ),
  {
    clause: 'You may spend four counters to remove this card from the game.',
    is: 'action',
    opens: ALWAYS,
    model: {
      concern: 'spend',
      row: { source: 'placedOnShip', counters: 4, steps: [{ kind: 'removeFromGame', of: { kind: 'sourceCard' } }] },
    },
  },
]);
