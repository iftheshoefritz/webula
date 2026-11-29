// The card definitions of TUC, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { COMPLETED, missionAbility } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';

export const TUC: CardDefinition[] = [
  defineCard('Aldea Aid Legendary Civilization', [
    // The opponents' half of the text is not checked: a solo table has no opponent's personnel.
    missionAbility(
      'Aldea',
      "When you complete this mission, place up to 12 total cost of your personnel involved beneath their owners' decks.",
      COMPLETED,
      { trigger: 'onComplete', completion: { kind: 'toDeckBottom', cap: 12 } }
    ),
  ]),
];
