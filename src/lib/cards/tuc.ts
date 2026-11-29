// The card definitions of TUC, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { scoreOnCompletion } from '../triggers/titles/completion';
import { COMPLETED, missionAbility } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';

export const TUC: CardDefinition[] = [
  defineCard('Debate Over Dinner', [
    // "Plays on a mission with no dilemmas beneath it (limit one per mission)." The Consume clause is left out (#1904).
    scoreOnCompletion(
      'When a player completes this mission, he or she may score 5 points.',
      'missionCard',
      { where: (event, { sourceSlot }) => sourceSlot?.index === event.missionIndex },
      5,
      { may: true }
    ),
  ]),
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
