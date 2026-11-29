// The card definitions of RtG, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { COMPLETED, missionAbility } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';

export const RtG: CardDefinition[] = [
  defineCard('Starbase 718 Investigate Cryosatellite', [
    missionAbility(
      'Starbase 718',
      'When your personnel complete this mission, you may place any number of unique personnel with a total cost of 6 or less from your discard pile at your headquarters mission where they could be played.',
      COMPLETED,
      { trigger: 'onComplete', completion: { kind: 'discardToHq', cap: 6 } }
    ),
  ]),
];
