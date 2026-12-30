import { defineCard } from '../model';
import { killedAtEndOfTurn } from '../../triggers/titles/delayed';
import { ONCE_EACH_TURN } from '../../useLimit';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Storil Courageous Captain', [
  usedInAttempt({
    text: 'While this personnel is attempting a mission, you may make the ship he is aboard Weapons +5 until the end of this mission attempt. If you do this, he is killed at the end of this turn. You may do this only once each turn.',
    label: 'Weapons +5',
    limit: ONCE_EACH_TURN,
    steps: [{ kind: 'modify', target: 'itsShip', changes: { weapons: 5 } }, { kind: 'killAtEndOfTurn' }],
  }),
  {
    ...killedAtEndOfTurn(0),
    rank: 10,
  },
]);
