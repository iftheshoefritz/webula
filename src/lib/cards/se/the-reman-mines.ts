import { rowAt } from '../../modifiers/builders';
import { counted } from '../../modifiers/model';
import { rowIsNamed, hasAffiliation, hasWord } from '../../modifiers/words';
import { personnel } from '../../tableView';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('The Reman Mines', [
  modifier(
    'Plays on {Remus}. Each of your [Rom] ships is Range +1 for each Reman you command (limit +3).',
    ALWAYS,
    rowAt('missionCard', 'any', {
      range: counted(
        ({ view, slot, target }) =>
          rowIsNamed(slot?.card?.row, 'Remus') && hasAffiliation(target, 'romulan')
            ? personnel(view, { unstopped: false }).filter((p) => hasWord(p.row?.species, 'reman')).length
            : 0,
        1,
        3,
      ),
    }),
  ),
]);
