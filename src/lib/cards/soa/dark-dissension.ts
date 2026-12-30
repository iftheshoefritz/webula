import { rowAt } from '../../modifiers/builders';
import type { AmountContext } from '../../modifiers/model';
import { hasIcon, isShip, isPersonnel, commanded } from '../../modifiers/words';
import { ships } from '../../tableView';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

// A [TN] ship on a ship row, and a [TN] personnel the player commands (Dark Dissension).
const tnShip = ({ view, target }: AmountContext) => hasIcon(target, 'tn') && isShip(target) && ships(view).some((s) => s.id === target.id);

const tnPersonnel = ({ view, target }: AmountContext) => hasIcon(target, 'tn') && isPersonnel(target) && commanded(view, target);

export default defineCard('Dark Dissension', [
  modifier(
    'Plays in your core. Your [TN] ships are each Weapons +1 and Shields -1. Your [TN] personnel are each Integrity -1 and Cunning +1.',
    ALWAYS,
    rowAt('core', 'any', {
      weapons: (c) => (tnShip(c) ? 1 : 0),
      shields: (c) => (tnShip(c) ? -1 : 0),
      integrity: (c) => (tnPersonnel(c) ? -1 : 0),
      cunning: (c) => (tnPersonnel(c) ? 1 : 0),
    }),
  ),
]);
