import { defineCard } from '../model';
import { killedAtEndOfTurn } from '../../triggers/titles/delayed';
import { ONCE_EACH_TURN } from '../../useLimit';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard("Ikat'ika Honorable Warrior", [
  usedInAttempt({
    text: 'While this personnel is attempting a mission, you may make him attributes +2 until the end of this mission attempt. If you do this, he is killed at the end of this turn. You may do this only once each turn.',
    label: 'Attributes +2',
    limit: ONCE_EACH_TURN,
    steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(2) }, { kind: 'killAtEndOfTurn' }],
  }),
  killedAtEndOfTurn(0),
]);
