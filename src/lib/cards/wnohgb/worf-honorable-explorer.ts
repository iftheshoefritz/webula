import { killedAtEndOfTurn } from '../../triggers/titles/delayed';
import { ONCE_EACH_TURN } from '../../useLimit';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Worf Honorable Explorer', [
  usedInAttempt({
    text: 'While this personnel is attempting a [GQ] mission, you may make him attributes +2 until the end of this mission attempt. If you do this, he is killed at the end of this turn. You may do this only once each turn.',
    label: 'Attributes +2',
    mission: { quadrant: 'g' },
    limit: ONCE_EACH_TURN,
    steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(2) }, { kind: 'killAtEndOfTurn' }],
  }),
  {
    ...killedAtEndOfTurn(0),
    rank: 20,
  },
]);
