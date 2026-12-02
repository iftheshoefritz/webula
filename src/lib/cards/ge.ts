// The card definitions of Ge, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, rowAt, shipAttributes } from '../modifiers/builders';
import { hasAffiliation, hasWord, isPersonnel } from '../modifiers/words';
import { distinctTitleCount, keywordCards, type TableView } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE, selfGain } from './modifierAbilities';

// The cards the player commands with the keyword `word`, by distinct title (#1683, `keywordCards`).
const titlesWith = (view: TableView, keyword: string): number => distinctTitleCount(keywordCards(view, { keyword }));

export const Ge: CardDefinition[] = [
  defineCard('Jasad', [
    // Each keyword counts its own titles, so a card with both counts twice.
    modifier(
      'While this personnel is aboard your [Car] ship, that ship is attributes +1 for each of your different Capture cards and each of your different Punishment cards.',
      WHILE,
      rowAt(
        'aboard',
        'itsShip',
        shipAttributes(({ view, target }) => (hasAffiliation(target, 'cardassian') ? titlesWith(view, 'capture') + titlesWith(view, 'punishment') : 0))
      )
    ),
  ]),
  defineCard("Queen's Borg Sphere Contingency Vessel", [
    modifier(
      'While this ship is at a [Bor] mission, personnel aboard it are attributes +1.',
      WHILE,
      rowAt('shipRow', 'crew', attributes(({ slot, target }) => (isPersonnel(target) && hasWord(slot?.card?.row?.affiliation, 'bor') ? 1 : 0)))
    ),
  ]),
  defineCard('Tuvok Undercover', [
    selfGain(
      'While this personnel is facing a dilemma and you have a [Maq] personnel present, this personnel is attributes +1 and gains Intelligence.',
      { span: 'facingDilemma', attrs: { integrity: 1, cunning: 1, strength: 1 }, skills: ['Intelligence'], partner: { anyOf: [{ icons: ['[maq]'] }], count: 1 } }
    ),
  ]),
];
