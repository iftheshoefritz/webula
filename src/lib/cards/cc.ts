// The card definitions of CC, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { discardACard } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { selfGain } from './modifierAbilities';

export const CC: CardDefinition[] = [
  defineCard('Yassim Vocal Martyr', [
    whenPlayed(
      'When you play this personnel, discard a card from hand.',
      discardACard()
    ),
  ]),
  defineCard('Scout Drone', [
    selfGain(
      'While this personnel is attempting an [AQ] mission, he is attributes +1.',
      { span: 'attemptingMission', attrs: { integrity: 1, cunning: 1, strength: 1 }, mission: { quadrant: 'a' } }
    ),
  ]),
  defineCard('Seven of Nine Ideal Candidate', [
    selfGain(
      'While this personnel is attempting a mission worth 50 or more points, she is Cunning +2 and gains Exobiology.',
      { span: 'attemptingMission', attrs: { cunning: 2 }, skills: ['Exobiology'], mission: { minPoints: 50 } }
    ),
  ]),
];
