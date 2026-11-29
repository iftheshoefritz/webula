// The card definitions of 50, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { scoreOnComplete } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';

export const SET_50: CardDefinition[] = [
  defineCard("Ba'ku Planet Safeguard Civilization", [
    scoreOnComplete(
      "Ba'ku Planet",
      'When you complete this mission, if none of your personnel completing it have Treachery, each player scores 5 points.',
      { kind: 'involvedLack', skill: 'treachery' },
      5,
      "each opponent's 5 points"
    ),
  ]),
];
