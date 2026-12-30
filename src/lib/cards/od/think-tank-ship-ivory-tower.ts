import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { ALWAYS, modifier } from '../modifierAbilities';
import { commandsNone } from '../../tableView';
import { titleMatches } from '../../playPlaces/words';
import { hostRule } from '../placeAbilities';

export default defineCard('Think Tank Ship Ivory Tower', [
  // (#3075) "A mission": any of the player's, completed too, by its printed points; a headquarters mission has none.
  // The table is the player's alone, so an opponent's mission is not reached (#2242).
  {
    clause: 'While you do not command {Unicomplex}, you may play this ship at a mission worth 50 or more points.',
    is: 'continuous',
    opens: { while: commandsNone({ of: 'missions', titled: 'Unicomplex' }, { text: 'you do not command {Unicomplex}' }) },
    model: {
      concern: 'place',
      row: {
        places: (_card, table, add) => {
          if (table.slots.some((s) => titleMatches(s.mission, 'Unicomplex'))) return;
          table.slots.forEach((s, i) => {
            if (Number(s.mission?.points) >= 50) add.slot(i);
          });
        },
      },
    },
  },
  hostRule('You may play Think Tank personnel aboard this ship.', ALWAYS),
  modifier(
    'Each Think Tank personnel aboard this ship gains Telepathy.',
    ALWAYS,
    rowAt('shipRow', 'crew', { skills: { gain: ['Telepathy'], who: { keyword: 'think tank' } } }),
  ),
]);
