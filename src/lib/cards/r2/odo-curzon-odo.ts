import { rowAt } from '../../modifiers/builders';
import { counted } from '../../modifiers/model';
import { hasSkill } from '../../modifiers/words';
import type { TableView } from '../../tableView';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

// The personnel of the discard pile with the skill `skill`, a card removed from the game there too.
const discardedWith = ({ discard }: TableView, skill: string) => discard.filter((c) => c.type === 'personnel' && hasSkill(c, skill)).length;

export default defineCard('Odo Curzon Odo', [
  modifier(
    'This personnel is Cunning +1 for each Diplomacy personnel in your discard pile (limit +4). This personnel is Strength +1 for each Security personnel in your discard pile (limit +4).',
    ALWAYS,
    rowAt('self', 'self', {
      cunning: counted(({ view }) => discardedWith(view, 'diplomacy'), 1, 4),
      strength: counted(({ view }) => discardedWith(view, 'security'), 1, 4),
    }),
  ),
]);
