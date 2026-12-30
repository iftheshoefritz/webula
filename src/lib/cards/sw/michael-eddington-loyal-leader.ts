import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';
import { killedAtEndOfTurn } from '../../triggers/titles/delayed';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Michael Eddington Loyal Leader', [
  // (#2963, 9a-2 of #2795) Ikat'ika's row with +3 and two skills gained, until the end of the attempt: "New skills that
  // are gained are not "listed skills"" (Play and Draw Cards › Skills, p. 9). "While this personnel is attempting a
  // mission" is the whole attempt (Glossary › attempting missions, p. 16), and the kill waits for the end of the turn.
  usedInAttempt({
    text: 'While this personnel is attempting a mission, you may make him attributes +3 and gain Honor and Leadership until the end of this mission attempt. If you do, he is killed at the end of this turn. You may do this only once each turn.',
    label: 'Attributes +3, Honor and Leadership',
    limit: ONCE_EACH_TURN,
    steps: [
      { kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(3) },
      { kind: 'gain', target: 'self', of: { kind: 'namedSkill', skill: 'Honor' }, until: 'attempt' },
      { kind: 'gain', target: 'self', of: { kind: 'namedSkill', skill: 'Leadership' }, until: 'attempt' },
      { kind: 'killAtEndOfTurn' },
    ],
  }),
  killedAtEndOfTurn(0, 'If you do, he is killed at the end of this turn.'),
]);
