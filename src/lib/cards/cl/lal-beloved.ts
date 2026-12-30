import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';
import { killedAtEndOfTurn } from '../../triggers/titles/delayed';
import { defineCard } from '../model';

export default defineCard('Lal Beloved', [
  // (#2962) "While this personnel is attempting a mission" is the span of 3.h to 5.a (Glossary › attempting missions,
  // p. 16). The cost reveals three Androids from hand, which stay there (Glossary › reveal, p. 19). "Any two skills" is
  // two gains of a skill of the player's choice. Both changes last until the end of the turn; the delayed kill beside
  // the ability is offered at the end of a turn she used it in.
  usedInAttempt({
    text: 'While this personnel is attempting a mission, you may reveal three Androids from hand to make her attributes +4 and gain any two skills until the end of the turn. If you do this, she is killed at the end of this turn. You may only do this once each turn.',
    label: 'Attributes +4 and gain two skills',
    limit: ONCE_EACH_TURN,
    cost: [{ kind: 'reveal', of: { kind: 'fromHand', count: 3, test: [{ species: ['android'] }], text: 'three Androids' } }],
    steps: [
      { kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(4), until: 'turn' },
      { kind: 'gain', target: 'self', of: { kind: 'skill', exclude: [] }, until: 'turn' },
      { kind: 'gain', target: 'self', of: { kind: 'skill', exclude: [] }, until: 'turn' },
      { kind: 'killAtEndOfTurn' },
    ],
  }),
  killedAtEndOfTurn(0, 'If you do this, she is killed at the end of this turn.'),
]);
