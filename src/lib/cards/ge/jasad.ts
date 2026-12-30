import { rowAt, shipAttributes } from '../../modifiers/builders';
import { hasAffiliation } from '../../modifiers/words';
import { type TableView, distinctTitleCount, keywordCards } from '../../tableView';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

// The cards the player commands with the keyword `word`, by distinct title (#1683, `keywordCards`).
const titlesWith = (view: TableView, keyword: string): number => distinctTitleCount(keywordCards(view, { keyword }));

export default defineCard('Jasad', [
  // Each keyword counts its own titles, so a card with both counts twice.
  modifier(
    'While this personnel is aboard your [Car] ship, that ship is attributes +1 for each of your different Capture cards and each of your different Punishment cards.',
    WHILE,
    rowAt(
      'aboard',
      'itsShip',
      shipAttributes(({ view, target }) =>
        hasAffiliation(target, 'cardassian') ? titlesWith(view, 'capture') + titlesWith(view, 'punishment') : 0,
      ),
    ),
  ),
]);
