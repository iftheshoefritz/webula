// The card definitions of CC, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { discardACard } from '../playModels/rows';
import { stopEventSubject } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { whenPlayed } from './effectAbilities';
import { selfGain } from './modifierAbilities';

export const CC: CardDefinition[] = [
  defineCard('Yassim Vocal Martyr', [whenPlayed('When you play this personnel, discard a card from hand.', discardACard())]),
  defineCard('Scout Drone', [
    selfGain('While this personnel is attempting an [AQ] mission, he is attributes +1.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      mission: { quadrant: 'a' },
    }),
  ]),
  defineCard('Seven of Nine Ideal Candidate', [
    selfGain('While this personnel is attempting a mission worth 50 or more points, she is Cunning +2 and gains Exobiology.', {
      span: 'attemptingMission',
      attrs: { cunning: 2 },
      skills: ['Exobiology'],
      mission: { minPoints: 50 },
    }),
  ]),
  defineCard('Are You Brain Dead?!', [
    // An interrupt of the hand (#2600) at the moments of the facing of a dilemma, a "While": "the word "while" (meaning
    // the interrupt can be played any time the indicated condition is true)" (Play and Draw Cards, p. 8), so no
    // once-per-dilemma limit, which binds the "when" responses alone (Glossary › actions › Response actions, p. 15). The
    // use names one of the unstopped personnel facing the dilemma (`eventSubject`), and the verb stop stops him or her
    // (Glossary › stopped, p. 19), so the dilemma's later actions pass over him or her.
    triggered(
      { while: 'personnelFacing', during: 'facingDilemma' },
      triggerRow(
        'While your personnel is facing a dilemma, stop that personnel.',
        'hand',
        { kind: 'facingDilemma' },
        [stopEventSubject()],
        {
          may: true,
        },
      ),
    ),
  ]),
];
