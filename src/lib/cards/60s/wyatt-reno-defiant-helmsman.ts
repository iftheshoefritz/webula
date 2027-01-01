import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Wyatt Reno Defiant Helmsman', [
  // Every ship of the solo table is "your" ship. `isStaffed` reads the row only while he is unstopped in the crew (#3271).
  modifier(
    "While this personnel is aboard your Defiant-class ship, subtract a [Cmd] icon from that ship's staffing requirements.",
    WHILE,
    rowAt('aboard', 'itsShip', { staffing: { subtract: ['[cmd]'], shipClass: 'defiant class' } }),
  ),
]);
