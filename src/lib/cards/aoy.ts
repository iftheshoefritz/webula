// The card definitions of AoY, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { COMPLETED, missionAbility } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { costAction } from './costAbilities';
import { mayChoice } from '../costModels/titles/handAndDiscard';

export const AoY: CardDefinition[] = [
  defineCard('Gateway Flee in Terror', [
    missionAbility('Gateway', 'When you complete this mission, flip it over.', COMPLETED, {
      trigger: 'onComplete',
      completion: { kind: 'flip' },
    }),
  ]),
  defineCard('Gonik', [
    costAction('When you play this personnel, you may choose an opponent to draw a card to make him cost -1.', {
      family: 'ownCost',
      playCost: mayChoice(1, 'Opponent draws a card', 'you may have an opponent draw a card'),
    }),
  ]),
  defineCard('Woteln', [
    // "When you play this personnel, you may choose a personnel in an opponent's discard pile they do not
    // command to make this personnel cost -2." The table models no opponent's discard pile.
    costAction(
      "When you play this personnel, you may choose a personnel in an opponent's discard pile they do not command to make this personnel cost -2.",
      {
        family: 'ownCost',
        playCost: mayChoice(
          2,
          'Choose a personnel in the opponent’s discard pile',
          'you may choose a personnel in an opponent’s discard pile',
        ),
      },
    ),
  ]),
];
