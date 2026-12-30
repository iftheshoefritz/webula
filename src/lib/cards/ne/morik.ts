import { rowAt, attributes } from '../../modifiers/builders';
import { printedOf } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Morik', [
  // (#3091) The printed cost of the costliest event of the core, added to each attribute; none with no event there. An
  // event placed on a mission or a ship is not in the core.
  modifier(
    "The cost of the event in your core that has the highest cost is added to this personnel's attributes.",
    ALWAYS,
    rowAt(
      'self',
      'self',
      attributes(({ view }) => Math.max(0, ...view.core.filter((c) => c.type === 'event').map((c) => printedOf(c, 'cost')))),
    ),
  ),
]);
