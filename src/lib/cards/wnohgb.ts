// The card definitions of WNOHGB, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { killedAtEndOfTurn } from '../triggers/titles/delayed';
import { ONCE_EACH_TURN } from '../useLimit';
import { PERSONNEL_PLUS, usedInAttempt } from './actionAbilities';
import { defineCard, type CardDefinition } from './model';

export const WNOHGB: CardDefinition[] = [
  defineCard('Worf Honorable Explorer', [
    usedInAttempt({
      text: 'While this personnel is attempting a [GQ] mission, you may make him attributes +2 until the end of this mission attempt. If you do this, he is killed at the end of this turn. You may do this only once each turn.',
      label: 'Attributes +2',
      mission: { quadrant: 'g' },
      limit: ONCE_EACH_TURN,
      steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(2) }, { kind: 'killAtEndOfTurn' }],
    }),
    killedAtEndOfTurn(0),
  ]),
];
