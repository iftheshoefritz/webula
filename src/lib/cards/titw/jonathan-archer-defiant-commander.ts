import { rowAt, when } from '../../modifiers/builders';
import { isPersonnel, hasIcon, hasAffiliation } from '../../modifiers/words';
import type { ViewCard } from '../../tableView';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

// An [AU][SF] card (Jonathan Archer Defiant Commander).
const auSf = (c: ViewCard): boolean => hasIcon(c, 'au') && hasAffiliation(c, 'starfleet');

export default defineCard('Jonathan Archer Defiant Commander', [
  // Archer, [AU][SF], is +1 himself.
  modifier(
    'While you have no cards in hand, each [AU][SF] personnel present is Cunning +1 (and Integrity +1 if they are aboard an [AU][SF] ship).',
    WHILE,
    rowAt('group', 'group', {
      cunning: when(({ view, target }) => view.hand.length === 0 && isPersonnel(target) && auSf(target), 1),
      integrity: when(({ view, target, ship }) => view.hand.length === 0 && isPersonnel(target) && auSf(target) && !!ship && auSf(ship), 1),
    }),
  ),
]);
